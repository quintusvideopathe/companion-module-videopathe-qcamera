import { InstanceBase, InstanceStatus, Regex, runEntrypoint } from '@companion-module/base'
import { buildActions } from './actions.js'
import { buildFeedbacks, buildPresets, defineVariables, feedbackValues, variableValues } from './readouts.js'

const DEFAULT_PORT = 2030
const DEFAULT_INTERVAL = 1000
const CATALOGUE_INTERVAL = 60000
const REQUEST_TIMEOUT = 5000
const COMMAND_ID = /^[a-zA-Z0-9_.-]+$/
const IPV6 = '[a-fA-F0-9.]*:[a-fA-F0-9:.]+'
const HOST_REGEX = `/^(?:${Regex.HOSTNAME.slice(2, -2)}\\.?|${IPV6}|\\[${IPV6}\\])?$/`
const HOST_PATTERN = new RegExp(HOST_REGEX.slice(1, -1))

function baseUrl(config) {
	const host = String(config.host ?? '').trim()
	const port = Number(config.port ?? DEFAULT_PORT)
	if (!host || !HOST_PATTERN.test(host) || !Number.isInteger(port) || port < 1 || port > 65535) return undefined
	const address = host.includes(':') && !host.startsWith('[') ? `[${host}]` : host
	const url = `http://${address}:${port}`
	return URL.canParse(url) ? url : undefined
}

async function request(connection, path, method = 'GET', timeout = REQUEST_TIMEOUT) {
	const signal = AbortSignal.any([connection.controller.signal, AbortSignal.timeout(timeout)])
	const response = await fetch(connection.url + path, { method, signal, redirect: 'error' })
	const result = await response.json().catch(() => undefined)
	if (!response.ok || result?.ok === false) {
		const reason = typeof result?.error === 'string' ? result.error : response.statusText
		throw new Error(`HTTP ${response.status}${reason ? ` · ${reason}` : ''}`)
	}
	if (typeof result !== 'object' || result === null || Array.isArray(result))
		throw new Error('Invalid QCamera JSON response')
	return result
}

class QCameraInstance extends InstanceBase {
	getConfigFields() {
		return [
			{ type: 'textinput', id: 'host', label: 'QCamera host (IP address or hostname)', default: '', regex: HOST_REGEX },
			{ type: 'number', id: 'port', label: 'QCamera HTTP port', default: DEFAULT_PORT, min: 1, max: 65535 },
			{
				type: 'number',
				id: 'pollInterval',
				label: 'State polling interval (ms)',
				default: DEFAULT_INTERVAL,
				min: 500,
				max: 10000,
			},
		]
	}

	async init(config) {
		this.setFeedbackDefinitions(buildFeedbacks(this))
		this.setPresetDefinitions(buildPresets(this.label))
		defineVariables(this)
		this.configure(config)
	}

	async configUpdated(config) {
		this.configure(config)
	}

	async destroy() {
		this.stop()
	}

	stop() {
		if (!this.connection) return
		this.connection.controller.abort()
		clearTimeout(this.connection.timer)
		this.connection = undefined
	}

	configure(config) {
		this.stop()
		this.setActionDefinitions(buildActions(this))
		this.publish(undefined)
		const url = baseUrl(config)
		if (!url) {
			this.updateStatus(InstanceStatus.BadConfig, 'Enter the QCamera host and HTTP port (2030 by default)')
			return
		}
		const interval = Number(config.pollInterval ?? DEFAULT_INTERVAL)
		const connection = {
			url,
			controller: new AbortController(),
			interval: Number.isFinite(interval) ? Math.min(10000, Math.max(500, interval)) : DEFAULT_INTERVAL,
			failures: 0,
			catalogueDue: 0,
			catalogue: undefined,
			polling: false,
			refreshSoon: false,
		}
		this.connection = connection
		this.updateStatus(InstanceStatus.Connecting)
		void this.poll(connection)
	}

	async updateCatalogue(connection) {
		if (Date.now() < connection.catalogueDue) return
		connection.catalogueDue = Date.now() + CATALOGUE_INTERVAL
		try {
			const result = await request(connection, '/api/commands', 'GET', 1500)
			if (connection !== this.connection || result.product !== 'QCamera' || !Array.isArray(result.commands)) return
			const commands = []
			const ids = new Set()
			for (const command of result.commands) {
				const { id, label, params } = command ?? {}
				if (typeof id !== 'string' || !COMMAND_ID.test(id) || ids.has(id)) continue
				commands.push({
					id,
					label: typeof label === 'string' ? label : id,
					params: typeof params === 'string' ? params : '',
				})
				ids.add(id)
			}
			const signature = JSON.stringify(commands)
			if (signature !== connection.catalogueSignature) {
				connection.catalogue = ids
				connection.catalogueSignature = signature
				this.setActionDefinitions(buildActions(this, commands))
			}
		} catch {
			/* The status endpoint owns connection status. Retry the catalogue separately. */
		}
	}

	async poll(connection) {
		if (connection !== this.connection || connection.polling) return
		connection.polling = true
		try {
			const state = await request(connection, '/api/status')
			if (connection !== this.connection) return
			if (state.product !== 'QCamera') throw new Error('The configured host did not report QCamera status')
			if (this.state === undefined) this.updateStatus(InstanceStatus.Ok)
			if (connection.failures) this.log('info', 'QCamera connection restored')
			connection.failures = 0
			this.publish(state)
			await this.updateCatalogue(connection)
		} catch (error) {
			if (connection !== this.connection) return
			if (connection.failures++ === 0) {
				connection.catalogueDue = 0
				this.log('warn', `Cannot read QCamera status: ${error.message}. Retrying with backoff.`)
				this.updateStatus(InstanceStatus.ConnectionFailure, error.message)
				this.publish(undefined)
			}
		} finally {
			connection.polling = false
			if (connection === this.connection) {
				const next = connection.failures
					? Math.max(connection.interval, Math.min(60000, 1000 * 2 ** Math.min(6, connection.failures - 1)))
					: connection.refreshSoon
						? 250
						: connection.interval
				connection.refreshSoon = false
				this.schedule(connection, next)
			}
		}
	}

	schedule(connection, delay) {
		clearTimeout(connection.timer)
		connection.timer = setTimeout(() => {
			connection.timer = undefined
			void this.poll(connection)
		}, delay)
	}

	commandSender({ requireCatalogue = false } = {}) {
		const connection = this.connection
		return async (command, params) => {
			// Variable resolution may have yielded while the operator edited the connection.
			if (connection !== this.connection) return
			if (!connection || this.state === undefined) throw new Error('QCamera is not connected')
			if (!COMMAND_ID.test(command)) throw new Error('Select a QCamera command')
			if (requireCatalogue && !connection.catalogue) throw new Error('QCamera has not supplied its command catalogue')
			if (connection.catalogue && !connection.catalogue.has(command)) {
				throw new Error(`QCamera does not advertise ${command}`)
			}
			const query = new URLSearchParams(Object.entries(params).map(([key, value]) => [key, String(value)]))
			try {
				const result = await request(connection, `/api/cmd/${command}${query.size ? `?${query}` : ''}`, 'POST')
				if (connection !== this.connection) return
				if (result.ok !== true) throw new Error('QCamera did not acknowledge the command')
				// A pending acknowledgement only means the camera queued it. Read back the state.
				if (connection.polling) connection.refreshSoon = true
				else this.schedule(connection, 250)
			} catch (error) {
				if (connection !== this.connection) return
				this.log('warn', `${command}: ${error.message}`)
				throw error
			}
		}
	}

	publish(state) {
		this.state = state
		const variables = variableValues(state)
		const changed = Object.fromEntries(
			Object.entries(variables).filter(([id, value]) => this.sentVariables?.[id] !== value),
		)
		this.sentVariables = variables
		if (Object.keys(changed).length) this.setVariableValues(changed)

		const feedbacks = feedbackValues(state)
		const ids = Object.keys(feedbacks).filter((id) => this.sentFeedbacks?.[id] !== feedbacks[id])
		this.sentFeedbacks = feedbacks
		if (ids.length) this.checkFeedbacks(...ids)
	}
}

runEntrypoint(QCameraInstance, [])
