import { defineStore } from 'pinia'
import { shallowRef } from 'vue'
import { workspace } from './core/state'

export const useWorkspace = defineStore('workspace', () => {
  const state = shallowRef(workspace.state())
  const pending = shallowRef(workspace.pending())
  workspace.subscribe(() => {
    state.value = workspace.state()
    pending.value = workspace.pending()
  })
  return { state, pending }
})

export { workspace }
