export const WAM_MIDI_EVENT = "wam-midi"
export const WAM_AUTOMATION_EVENT = "wam-automation"

const hosts = new WeakMap<AudioContext, Promise<string>>()

export async function initializeWamHost(context: AudioContext): Promise<string> {
	let host = hosts.get(context)
	if (!host) {
		host = (async () => {
			const { default: initialize } =
				await import("@webaudiomodules/sdk/src/initializeWamHost.js")
			const [groupId] = await initialize(context)
			return groupId
		})()
		hosts.set(context, host)
		host.catch(() => hosts.delete(context))
	}
	return host
}
