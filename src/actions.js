const choices = (values) => values.map((value) => (typeof value === 'string' ? { id: value, label: value } : value))
const select = (id, label, values, initial = values[0]) => ({
	id,
	label,
	type: 'dropdown',
	choices: choices(values),
	default: typeof initial === 'string' ? initial : initial.id,
})
const value = (values, initial) => select('value', 'Setting', values, initial)
const text = (id, label, initial = '') => ({ id, label, type: 'textinput', default: initial, useVariables: true })
const number = (id, label, initial, min, max, step = 1) => ({
	id,
	label,
	type: 'number',
	default: initial,
	min,
	max,
	step,
})
const amount = (label, initial, min, max, step) => number('value', label, initial, min, max, step)
const on = select('on', 'State', ['toggle', { id: 'true', label: 'On' }, { id: 'false', label: 'Off' }])
const mode = value(['auto', 'manual', 'toggle'])
const mark = select('value', 'Mark', ['A', 'B'])
const seconds = number('seconds', 'Duration (s, 0 uses the default)', 0, 0, 120, 0.1)
const calibration = (label) => amount(label, 0, -50, 50)

const commands = [
	['record.start', 'Recording: Start'],
	['record.stop', 'Recording: Stop'],
	['record.toggle', 'Recording: Toggle'],
	['camera.lens', 'Camera: Select front or rear lens', [value(['front', 'back', 'toggle'], 'back')]],
	[
		'camera.zoom',
		'Camera: Set zoom',
		[amount('Zoom ratio', 1, 0.1, 100, 0.01), { ...seconds, label: 'Ramp duration (s, 0 is immediate)' }],
		['seconds'],
	],
	['camera.torch', 'Camera: Torch', [on, number('level', 'Brightness level (0 keeps current)', 0, 0, 100)], ['level']],
	['camera.stabilisation', 'Camera: Electronic stabilisation', [on]],
	['dual.focus', 'Dual camera: Choose the picture to control', [value(['1', '2'])]],
	['dual.swap', 'Dual camera: Swap panes'],
	['exposure.mode', 'Exposure: Auto / Manual', [mode]],
	['exposure.iso', 'Exposure: Set ISO', [amount('ISO', 400, 1, 102400)]],
	['exposure.shutter', 'Exposure: Set shutter', [amount('Denominator (50 means 1/50 s)', 50, 1, 32000)]],
	['exposure.isoCeiling', 'Exposure: Set ISO ceiling', [amount('ISO (0 disables)', 0, 0, 102400)]],
	['exposure.shutterCeiling', 'Exposure: Set shutter ceiling', [amount('Denominator (0 disables)', 0, 0, 32000)]],
	['exposure.compensation', 'Exposure: Set compensation', [amount('Stops', 0, -3, 3, 0.1)]],
	['exposure.mains', 'Exposure: Mains frequency', [value(['none', '50', '60'])]],
	['wb.mode', 'White balance: Auto / Manual', [mode]],
	['wb.kelvin', 'White balance: Set kelvin', [amount('Kelvin', 5600, 2000, 10000)]],
	['focus.mode', 'Focus: Auto / Manual', [mode]],
	['focus.dioptres', 'Focus: Set lens distance', [amount('Dioptres (0 is infinity)', 0, 0, 100, 0.01)]],
	[
		'focus.mark',
		'Focus: Save or clear a mark',
		[
			mark,
			select('method', 'Operation', ['capture', 'set', 'clear']),
			{
				...number('dioptres', 'Dioptres (0 is infinity)', 0, 0, 100, 0.01),
				isVisibleExpression: "$(options:method) == 'set'",
			},
		],
	],
	['focus.rack', 'Focus: Pull to a mark', [mark, seconds], ['seconds']],
	['color.tint', 'Colour: Set tint', [calibration('Tint')]],
	[
		'color.gain',
		'Colour: Set channel gain',
		[select('channel', 'Channel', ['red', 'green', 'blue']), calibration('Gain')],
	],
	[
		'color.pedestal',
		'Colour: Set pedestal',
		[select('channel', 'Channel', ['master', 'red', 'green', 'blue']), calibration('Pedestal')],
	],
	['color.reset', 'Colour: Reset trims'],
	['assist.peaking', 'Viewfinder: Focus peaking', [on]],
	['assist.zebra', 'Viewfinder: Zebra', [on]],
	['assist.falsecolor', 'Viewfinder: False colour', [on]],
	['assist.grayscale', 'Viewfinder: Monochrome', [on]],
	['marker.crosshair', 'Viewfinder: Centre crosshair', [on]],
	['marker.level', 'Viewfinder: Spirit level', [value(['off', 'h', 'v', 'hv'])]],
	['marker.guides', 'Viewfinder: Set framing guides from JSON', [text('value', 'JSON array of guides', '[]')]],
	[
		'tally.connect',
		'Tally: Connect to switcher',
		[
			select('mixer', 'Protocol', ['vmix', 'atem', 'obs', 'tsl', 'tsl5']),
			text('host', 'Switcher host'),
			number('port', 'Port (0 uses protocol default)', 0, 0, 65535),
			text('input', 'Input or source name'),
			select('field', 'TSL field', [{ id: '', label: 'Keep current' }, 'RIGHT', 'TEXT', 'LEFT']),
		],
		['port'],
	],
	['tally.disconnect', 'Tally: Disconnect switcher'],
	[
		'return.configure',
		'Programme return: Configure source',
		[
			select('protocol', 'Protocol', ['ndi', 'omt', 'srt', 'webrtc']),
			text('name', 'Source name'),
			text('address', 'Source address or URL'),
		],
	],
	['return.scan', 'Programme return: Scan sources'],
	['return.show', 'Programme return: Show', [select('mode', 'Display mode', ['widget', 'preview'])]],
	['return.hide', 'Programme return: Hide'],
	['audio.gain', 'Audio: Set microphone trim', [amount('Gain (dB)', 0, -20, 20, 0.1)]],
	['audio.pad', 'Audio: Set input pad', [value(['0', '-10', '-20'])]],
	['audio.lowcut', 'Audio: Set low cut', [amount('Frequency (Hz, 0 disables)', 0, 0, 400)]],
	['audio.limiter', 'Audio: Set peak limiter', [amount('Ceiling (dBFS, 0 disables)', 0, -30, 0, 0.1)]],
	['audio.denoise', 'Audio: Noise suppression', [on]],
	['audio.channels', 'Audio: Stereo or dual mono', [value(['stereo', 'dualmono'])]],
	['audio.source', 'Audio: Set microphone profile', [value(['auto', 'camcorder', 'unprocessed', 'voice', 'mic'])]],
	['audio.preset', 'Audio: Apply preset', [value(['standard', 'concert', 'interview'])]],
	[
		'meter.thresholds',
		'Audio: Set meter thresholds',
		[
			number('warn', 'Warning (dBFS)', -8, -60, 0),
			number('peak', 'Peak (dBFS)', -3, -60, 0),
			{ id: 'zoned', type: 'checkbox', label: 'Colour only the part above each threshold', default: false },
		],
	],
]

export const actionId = (command) => command.replaceAll('.', '_')

export function commandParams(value) {
	if (typeof value !== 'object' || value === null || Array.isArray(value))
		throw new Error('Enter a JSON object of command parameters')
	for (const [key, param] of Object.entries(value)) {
		if (
			!/^[a-zA-Z0-9_]+$/.test(key) ||
			!(typeof param === 'string' || typeof param === 'boolean' || Number.isFinite(param))
		) {
			throw new Error('Command parameters must be strings, numbers, or booleans')
		}
	}
	return value
}

async function resolveText(field, input, context) {
	const string = String(input ?? '').trim()
	return field.useVariables && string.includes('$(') ? (await context.parseVariablesInString(string)).trim() : string
}

export function buildActions(instance, catalogue) {
	const actions = Object.fromEntries(
		commands.map(([command, name, options = [], omitZero = []]) => [
			actionId(command),
			{
				name,
				options,
				callback: async ({ options: values }, context) => {
					const send = instance.commandSender()
					const params = {}
					for (const field of options) {
						const raw = values[field.id] ?? field.default
						const resolved = field.type === 'textinput' ? await resolveText(field, raw, context) : raw
						if (resolved === '' || (resolved === 0 && omitZero.includes(field.id))) continue
						params[field.id] = resolved
					}
					if (command === 'focus.mark') {
						if (params.method !== 'set') delete params.dioptres
						if (params.method === 'clear') params.clear = 1
						delete params.method
					}
					if (command === 'marker.guides' && !Array.isArray(JSON.parse(params.value ?? ''))) {
						throw new Error('Enter a JSON array of framing guides')
					}
					await send(command, commandParams(params))
				},
			},
		]),
	)
	const commandOptions =
		catalogue === undefined
			? commands.map(([id, label]) => ({ id, label }))
			: catalogue.map(({ id, label, params }) => ({ id, label: params ? `${label} · ${params}` : label }))
	const parameters = text('parameters', 'Parameters as a JSON object', '{}')
	actions.execute_command = {
		name: 'Advanced: Execute a QCamera command',
		description: 'Uses the command catalogue reported by QCamera. Enter parameter names and values as JSON.',
		options: [
			{ ...select('command', 'Command', commandOptions, commandOptions[0] ?? ''), allowCustom: true },
			parameters,
		],
		callback: async ({ options }, context) => {
			const send = instance.commandSender({ requireCatalogue: true })
			const resolved = await resolveText(parameters, options.parameters ?? '{}', context)
			await send(String(options.command ?? ''), commandParams(JSON.parse(resolved || '{}')))
		},
	}
	return actions
}
