import registerTB303Processor from "./processor.js"
import { TB303_DESCRIPTOR, TB303_ID, TB303_PARAMETERS } from "./parameters"
import { createTB303Gui, destroyTB303Gui } from "./gui"

const modules = new WeakMap<AudioContext, Promise<void>>()

export async function createTB303Plugin(groupId: string, context: AudioContext) {
	// Imported on demand: WamNode extends AudioWorkletNode, which only browsers have.
	const [webAudioModule, wamNode, { default: addFunctionModule }] = await Promise.all([
		import("@webaudiomodules/sdk/src/WebAudioModule.js"),
		import("@webaudiomodules/sdk/src/WamNode.js"),
		import("@webaudiomodules/sdk/src/addFunctionModule.js")
	])
	// The SDK's type declarations need `@webaudiomodules/api`, which it does not install.
	const WebAudioModule: any = webAudioModule.default
	const WamNode: any = wamNode.default
	let loading = modules.get(context)
	if (!loading) {
		loading = (async () => {
			await WamNode.addModules(context, TB303_ID)
			await addFunctionModule(
				context.audioWorklet,
				registerTB303Processor,
				TB303_ID,
				TB303_PARAMETERS
			)
		})()
		modules.set(context, loading)
		loading.catch(() => modules.delete(context))
	}
	await loading
	class TB303Module extends WebAudioModule {
		constructor() {
			super(groupId, context)
			Object.assign(this._descriptor, TB303_DESCRIPTOR)
		}
		async createAudioNode() {
			const node = new WamNode(this, {
				numberOfInputs: 0,
				numberOfOutputs: 1,
				outputChannelCount: [2]
			})
			try {
				await node._initialize()
				return node
			} catch (error) {
				node.destroy()
				throw error
			}
		}
		async createGui() {
			return createTB303Gui(this.audioNode)
		}
		async destroyGui(gui: HTMLElement) {
			destroyTB303Gui(gui)
		}
	}
	return new TB303Module().initialize()
}
