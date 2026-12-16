import { combineRgb } from '@companion-module/base'
import { actionId } from './actions.js'

const protocols = ['NDI', 'OMT', 'RTSP', 'SRT', 'WebRTC']
const green = combineRgb(4, 120, 87)
const red = combineRgb(185, 28, 28)
const amber = combineRgb(180, 83, 9)
const grey = combineRgb(55, 65, 81)
const white = combineRgb(255, 255, 255)

const readouts = [
	['recording', 'Recording', (state) => state?.recording?.active],
	['recording_file', 'Current recording file', (state) => state?.recording?.file],
	['recording_elapsed_ms', 'Recording elapsed time (ms)', (state) => state?.recording?.elapsedMs],
	[
		'recording_elapsed',
		'Recording elapsed time (HH:MM:SS)',
		(state) => {
			if (!Number.isFinite(state?.recording?.elapsedMs)) return ''
			const seconds = Math.max(0, Math.floor(state.recording.elapsedMs / 1000))
			return [Math.floor(seconds / 3600), Math.floor(seconds / 60) % 60, seconds % 60]
				.map((value) => String(value).padStart(2, '0'))
				.join(':')
		},
	],
	['recording_pieces_closed', 'Completed recording segments', (state) => state?.recording?.piecesClosed],
	['lens', 'Active lens', (state) => state?.video?.lens],
	['zoom', 'Zoom ratio', (state) => state?.video?.zoom],
	[
		'resolution',
		'Camera resolution',
		(state) => (state?.video?.width && state?.video?.height ? `${state.video.width} × ${state.video.height}` : ''),
	],
	['iso', 'ISO', (state) => state?.exposure?.iso],
	['shutter', 'Shutter', (state) => state?.exposure?.shutter],
	['exposure_mode', 'Exposure mode', (state) => state?.exposure?.mode],
	['white_balance_kelvin', 'White balance (kelvin)', (state) => state?.whiteBalance?.kelvin],
	['white_balance_mode', 'White balance mode', (state) => state?.whiteBalance?.mode],
	['focus_mode', 'Focus mode', (state) => state?.focus?.mode],
	['focus_dioptres', 'Focus distance (dioptres)', (state) => state?.focus?.dioptres],
	['focus_mark_a', 'Focus mark A (dioptres)', (state) => state?.focus?.marks?.A],
	['focus_mark_b', 'Focus mark B (dioptres)', (state) => state?.focus?.marks?.B],
	['tally_state', 'Tally state', (state) => state?.tally?.state],
	['tally_mixer', 'Tally mixer protocol', (state) => state?.tally?.mixer],
	['tally_input', 'Tally mixer input', (state) => state?.tally?.input],
	['dual_focused', 'Selected camera in dual mode', (state) => state?.dual?.focused],
	['return_showing', 'Programme return visible', (state) => state?.return?.showing],
	['return_mode', 'Programme return display mode', (state) => state?.return?.mode],
	['return_protocol', 'Programme return protocol', (state) => state?.return?.protocol],
	['return_source', 'Programme return source name', (state) => state?.return?.name],
	['return_error', 'Programme return error', (state) => state?.return?.error],
]

const optionalValue = (value) => (['string', 'boolean'].includes(typeof value) || Number.isFinite(value) ? value : '')
const streamKey = (protocol, field) => `stream_${protocol.toLowerCase()}_${field}`
const stream = (state, protocol) =>
	Array.isArray(state?.streams) ? state.streams.find((feed) => feed?.protocol === protocol) : undefined
const streamVariables = [
	['running', 'Running'],
	['health', 'Health'],
	['receivers', 'Receiver count'],
	['reason', 'Reason'],
	['format', 'Format'],
]

export function defineVariables(instance) {
	instance.setVariableDefinitions([
		{ variableId: 'connected', name: 'QCamera connected' },
		...readouts.map(([variableId, name]) => ({ variableId, name })),
		...protocols.flatMap((protocol) =>
			streamVariables.map(([id, label]) => ({
				variableId: streamKey(protocol, id),
				name: `${protocol} • ${label}`,
			})),
		),
	])
}

export function variableValues(state) {
	return Object.fromEntries([
		['connected', state !== undefined],
		...readouts.map(([id, , get]) => [id, optionalValue(get(state))]),
		...protocols.flatMap((protocol) => {
			const feed = stream(state, protocol)
			return streamVariables.map(([id]) => [streamKey(protocol, id), optionalValue(feed?.[id])])
		}),
	])
}

const feedbacks = [
	['connected', 'QCamera connected', (state) => state !== undefined, green],
	['recording', 'Recording is active', (state) => state?.recording?.active === true, red],
	['peaking', 'Focus peaking is on', (state) => state?.assists?.peaking === true, green],
	['zebra', 'Zebra is on', (state) => state?.assists?.zebra === true, green],
	['false_colour', 'False colour is on', (state) => state?.assists?.falseColor === true, green],
	['monochrome', 'Monochrome is on', (state) => state?.assists?.grayscale === true, green],
	['torch', 'Torch is on', (state) => state?.video?.torch === true, amber],
	['stabilisation', 'Electronic stabilisation is on', (state) => state?.stabilisation === true, green],
	['dual', 'Dual camera is active', (state) => state?.dual?.active === true, green],
	['manual_exposure', 'Exposure is manual', (state) => state?.exposure?.mode === 'manual', green],
	['manual_white_balance', 'White balance is manual', (state) => state?.whiteBalance?.mode === 'manual', green],
	['manual_focus', 'Focus is manual', (state) => state?.focus?.mode === 'manual', green],
	['return_showing', 'Programme return is visible', (state) => state?.return?.showing === true, green],
]

const protocolField = {
	id: 'protocol',
	type: 'dropdown',
	label: 'Protocol',
	default: 'NDI',
	choices: protocols.map((id) => ({ id, label: id })),
}
export function buildFeedbacks(instance) {
	const definition = (name, callback, bgcolor = green, options = []) => ({
		type: 'boolean',
		name,
		defaultStyle: { bgcolor, color: white },
		options,
		callback,
	})
	return {
		...Object.fromEntries(
			feedbacks.map(([id, name, get, color]) => [id, definition(name, () => get(instance.state), color)]),
		),
		tally_program: definition('Tally is Programme', () => instance.state?.tally?.state === 'program', red),
		tally_preview: definition('Tally is Preview', () => instance.state?.tally?.state === 'preview'),
		stream_running: definition(
			'Network stream is running',
			({ options }) => stream(instance.state, options.protocol)?.running === true,
			green,
			[protocolField],
		),
		stream_health: definition(
			'Network stream health matches',
			({ options }) => stream(instance.state, options.protocol)?.health === options.health,
			amber,
			[
				protocolField,
				{
					id: 'health',
					type: 'dropdown',
					label: 'Health',
					default: 'caution',
					choices: ['good', 'caution', 'alert', 'critical'].map((id) => ({ id, label: id })),
				},
			],
		),
	}
}

export function feedbackValues(state) {
	return {
		...Object.fromEntries(feedbacks.map(([id, , get]) => [id, get(state)])),
		tally_program: state?.tally?.state === 'program',
		tally_preview: state?.tally?.state === 'preview',
		stream_running: JSON.stringify(protocols.map((protocol) => stream(state, protocol)?.running === true)),
		stream_health: JSON.stringify(protocols.map((protocol) => stream(state, protocol)?.health)),
	}
}

export function buildPresets(label) {
	const presets = {}
	const variable = (id) => `$(${label}:${id})`
	const offline = {
		feedbackId: 'connected',
		options: {},
		isInverted: true,
		style: { bgcolor: combineRgb(127, 29, 29), color: white },
	}
	const button = (id, category, name, text, command, options = {}, feedbacks = []) => {
		presets[id] = {
			type: 'button',
			category,
			name,
			style: { text, size: 'auto', bgcolor: grey, color: white },
			steps: [{ down: command ? [{ actionId: actionId(command), options }] : [], up: [] }],
			feedbacks: [...feedbacks, offline],
		}
	}
	const light = (feedbackId, bgcolor = green, options = {}) => ({
		feedbackId,
		options,
		style: { bgcolor, color: white },
	})
	button('rec_start', 'Recording', 'Start recording', 'REC\nSTART', 'record.start', {}, [light('recording', red)])
	button('rec_stop', 'Recording', 'Stop recording', 'REC\nSTOP', 'record.stop')
	button('rec_toggle', 'Recording', 'Toggle recording', 'REC', 'record.toggle', {}, [light('recording', red)])
	button('rec_time', 'Recording', 'Recording elapsed time', variable('recording_elapsed'), null, {}, [
		light('recording', red),
	])
	button('tally', 'Monitoring', 'Preview / Programme tally', `TALLY\n${variable('tally_state')}`, null, {}, [
		light('tally_preview'),
		light('tally_program', red),
	])
	button('lens', 'Camera', 'Switch front / rear lens', `LENS\n${variable('lens')}`, 'camera.lens', { value: 'toggle' })
	button('torch', 'Camera', 'Toggle torch', 'TORCH', 'camera.torch', { on: 'toggle' }, [light('torch', amber)])
	for (const [command, feedback] of [
		['peaking', 'peaking'],
		['zebra', 'zebra'],
		['falsecolor', 'false_colour'],
		['grayscale', 'monochrome'],
	]) {
		const title = feedback.replace('_', ' ').toUpperCase()
		button(feedback, 'Viewfinder', title, title, `assist.${command}`, { on: 'toggle' }, [light(feedback)])
	}
	for (const mark of ['A', 'B']) {
		button(`focus_capture_${mark}`, 'Focus', `Capture mark ${mark}`, `MARK\n${mark}`, 'focus.mark', {
			value: mark,
			method: 'capture',
		})
		button(`focus_rack_${mark}`, 'Focus', `Pull focus to ${mark}`, `FOCUS\n${mark}`, 'focus.rack', { value: mark })
	}
	button('return_show', 'Programme return', 'Show return widget', 'PGM\nSHOW', 'return.show', { mode: 'widget' }, [
		light('return_showing'),
	])
	button('return_hide', 'Programme return', 'Hide return', 'PGM\nHIDE', 'return.hide')
	for (const protocol of protocols) {
		button(
			`read_${protocol.toLowerCase()}`,
			'Network streams',
			`${protocol} output status`,
			`${protocol}\n${variable(streamKey(protocol, 'health'))}`,
			null,
			{},
			[light('stream_running', green, { protocol })],
		)
	}
	return presets
}
