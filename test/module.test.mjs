import assert from 'node:assert/strict'
import { once } from 'node:events'
import { createServer } from 'node:http'
import { setTimeout as delay } from 'node:timers/promises'
import { mock, test } from 'node:test'
import { buildActions } from '../src/actions.js'

let Connection
const statuses = { BadConfig: 'bad-config', Connecting: 'connecting', Ok: 'ok', ConnectionFailure: 'failed' }
mock.module('@companion-module/base', {
	namedExports: {
		InstanceStatus: statuses,
		Regex: { HOSTNAME: '/^[a-zA-Z0-9-]+(?:\\.[a-zA-Z0-9-]+)*$/' },
		combineRgb: () => 0,
		InstanceBase: class {
			label = 'camera'
			statuses = []
			variables = {}
			checks = []
			logs = []
			updateStatus(status) {
				this.statuses.push(status)
			}
			log(...message) {
				this.logs.push(message)
			}
			setActionDefinitions(actions) {
				this.actions = actions
			}
			setFeedbackDefinitions(feedbacks) {
				this.feedbacks = feedbacks
			}
			setPresetDefinitions(presets) {
				this.presets = presets
			}
			setVariableDefinitions() {}
			setVariableValues(values) {
				Object.assign(this.variables, values)
			}
			checkFeedbacks(...ids) {
				this.checks.push(ids)
			}
		},
		runEntrypoint(connection) {
			Connection = connection
		},
	},
})
await import('../src/main.js')

const context = { parseVariablesInString: async (text) => text.replace('$(custom:source)', 'Cam A & B') }
const snapshot = () => ({
	product: 'QCamera',
	recording: { active: false, elapsedMs: 0 },
	video: { width: 1920, height: 1080, lens: 'back' },
	tally: { state: 'preview' },
	streams: [{ protocol: 'NDI', running: true, health: 'good', receivers: 2 }],
})

async function until(predicate) {
	for (let attempt = 0; attempt < 160; attempt++) {
		if (predicate()) return
		await delay(20)
	}
	assert.fail('Timed out waiting for the QCamera module')
}

async function fixture(t) {
	let state = snapshot()
	let httpStatus = 200
	const calls = []
	const commands = ['record.start', 'record.stop', 'camera.zoom', 'focus.mark', 'return.configure', 'tally.connect']
	const server = createServer((request, response) => {
		const url = new URL(request.url, 'http://127.0.0.1')
		calls.push({ method: request.method, path: url.pathname, params: Object.fromEntries(url.searchParams) })
		response.setHeader('content-type', 'application/json')
		const reply = (data, status = 200) => {
			response.statusCode = status
			response.end(JSON.stringify(data))
		}
		if (url.pathname === '/api/status') return reply(state, httpStatus)
		if (url.pathname === '/api/commands')
			return reply({
				product: 'QCamera',
				commands: commands.map((id) => ({ id, label: id, params: '' })),
			})
		if (url.pathname === '/api/cmd/camera.zoom') return reply({ ok: false, error: 'camera-unavailable' }, 400)
		if (url.pathname === '/api/cmd/record.start') {
			state = { ...state, recording: { active: true, file: 'take.mp4', elapsedMs: 63000 } }
			return reply({ ok: true, pending: true })
		}
		return reply({ ok: true })
	})
	server.listen(0, '127.0.0.1')
	await once(server, 'listening')
	const connection = new Connection()
	t.after(async () => {
		await connection.destroy()
		server.closeAllConnections()
		await new Promise((resolve) => server.close(resolve))
	})
	return {
		connection,
		calls,
		state: (value) => {
			state = value
		},
		failStatus: (status) => {
			httpStatus = status
		},
		config: { host: '127.0.0.1', port: server.address().port, pollInterval: 1000 },
		ready: () => until(() => connection.actions.execute_command.options[0].choices.length === commands.length),
		press: (id, options = {}, actionContext = context) => connection.actions[id].callback({ options }, actionContext),
	}
}

test('first load with empty or malformed host sends no requests', async (t) => {
	const { connection, config, calls } = await fixture(t)
	const host = connection.getConfigFields().find((field) => field.id === 'host')
	assert.equal(host.default, '')
	await connection.init({ ...config, host: host.default })
	await connection.configUpdated({ ...config, host: 'http://127.0.0.1' })
	assert.equal(connection.statuses.at(-1), statuses.BadConfig)
	assert.deepEqual(calls, [])
})

test('status is read before the catalogue and supplies tally, streams and variables', async (t) => {
	const { connection, config, ready, calls } = await fixture(t)
	await connection.init(config)
	await ready()
	assert.deepEqual(
		calls.map((call) => call.path),
		['/api/status', '/api/commands'],
	)
	assert.equal(connection.feedbacks.tally_preview.callback(), true)
	assert.equal(connection.feedbacks.stream_running.callback({ options: { protocol: 'NDI' } }), true)
	assert.equal(connection.variables.stream_ndi_receivers, 2)
	assert.equal(connection.variables.resolution, '1920 × 1080')
	connection.checks.length = 0
	await until(() => calls.filter((call) => call.path === '/api/status').length === 2)
	assert.deepEqual(connection.checks, [])
})

test('commands use POST query parameters, and a pending REC waits for the subsequent status', async (t) => {
	const { connection, config, ready, press, calls } = await fixture(t)
	await connection.init(config)
	await ready()

	await press('record_start')
	assert.equal(connection.feedbacks.recording.callback(), false)
	await until(() => connection.feedbacks.recording.callback())
	assert.equal(connection.variables.recording_elapsed, '00:01:03')
	assert.equal(connection.variables.recording_file, 'take.mp4')

	await press('focus_mark', { value: 'B', method: 'clear' })
	assert.deepEqual(calls.at(-1), { method: 'POST', path: '/api/cmd/focus.mark', params: { value: 'B', clear: '1' } })

	await press('execute_command', {
		command: 'return.configure',
		parameters: '{"protocol":"ndi","name":"$(custom:source)"}',
	})
	assert.deepEqual(calls.at(-1), {
		method: 'POST',
		path: '/api/cmd/return.configure',
		params: { protocol: 'ndi', name: 'Cam A & B' },
	})

	await assert.rejects(press('camera_zoom', { value: 2 }), /camera-unavailable/)
	assert.equal(connection.statuses.at(-1), statuses.Ok)
	await assert.rejects(press('assist_zebra'), /does not advertise assist.zebra/)
	assert.ok(calls.every((call) => call.path !== '/api/cmd/assist.zebra'))
})

test('failed startup retries status alone, then returns to normal polling after recovery', async (t) => {
	const { connection, config, ready, failStatus, calls } = await fixture(t)
	failStatus(503)
	await connection.init(config)
	await until(() => connection.statuses.at(-1) === statuses.ConnectionFailure)
	assert.deepEqual(
		calls.map((call) => call.path),
		['/api/status'],
	)
	failStatus(200)
	await ready()
	assert.deepEqual(
		calls.map((call) => call.path),
		['/api/status', '/api/status', '/api/commands'],
	)
	assert.equal(connection.logs.filter(([level]) => level === 'warn').length, 1)
	assert.equal(connection.statuses.at(-1), statuses.Ok)
})

test('a command waiting for option variables cannot run on the next configuration', async (t) => {
	const { connection, config, ready, press, calls } = await fixture(t)
	await connection.init(config)
	await ready()
	let resolve
	const waiting = new Promise((done) => {
		resolve = done
	})
	const action = press(
		'return_configure',
		{ protocol: 'ndi', name: '$(custom:source)' },
		{ parseVariablesInString: () => waiting },
	)
	await connection.configUpdated({ ...config, host: '' })
	resolve('Main Camera')
	await action
	assert.ok(calls.every((call) => !call.path.startsWith('/api/cmd/')))
})

test('dedicated actions use stable identifiers and expose advanced catalogue commands', () => {
	const actions = buildActions({}, [{ id: 'legacy.example', label: 'Legacy action', params: 'value: string' }])
	assert.ok(actions.record_start)
	assert.ok(actions.marker_guides)
	assert.equal(actions.execute_command.options[0].choices[0].id, 'legacy.example')
})
