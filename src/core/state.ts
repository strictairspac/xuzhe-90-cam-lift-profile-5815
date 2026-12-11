import { fields, seedRecords } from '../domain/records'
import { controls } from '../domain/controls'
import { readState, writeState } from './storage'
import { evaluate } from '../domain/analysis'
import { validateFields } from './validation'
import type { Item, Parameters, Role, Snapshot, State } from './types'

export function createWorkspace() {
  let current: State = readState() ?? { items: structuredClone(seedRecords), runs: [], handoffs: [], role: 'operator' }
  let pending: Snapshot | undefined
  const observers = new Set<() => void>()

  function notify() {
    for (const refresh of observers) refresh()
  }

  function commit(next: State) {
    const error = writeState(next)
    if (!error) {
      current = next
      notify()
    }
    return error
  }

  return {
    state: () => current,
    pending: () => pending,
    subscribe(refresh: () => void) {
      observers.add(refresh)
      return () => { observers.delete(refresh) }
    },
    role(role: Role) { return commit({ ...current, role }) },
    save(source: Item) {
      if (current.role !== 'operator') return '当前身份仅可查看原始记录。'
      const item = { ...source, name: source.name.trim(), group: source.group.trim(), values: { ...source.values } }
      if (!item.name || !item.group) return '请填写记录名称和分组。'
      const error = validateFields(fields, item.values)
      if (error) return error
      if (!item.id) return commit({ ...current, items: [...current.items, { ...item, id: crypto.randomUUID() }] })
      return commit({ ...current, items: current.items.map(existing => existing.id === item.id ? item : existing) })
    },
    remove(id: string) {
      if (current.role !== 'operator') return '当前身份仅可查看原始记录。'
      return commit({ ...current, items: current.items.filter(item => item.id !== id) })
    },
    run(parameters: Parameters, scenario: string, selected: string[]) {
      if (current.role === 'reader') return '访客仅可查看已有结论。'
      const items = current.items.filter(item => selected.includes(item.id))
      if (!items.length) return '请至少选择一条记录。'
      const error = validateFields(controls, parameters)
      if (error) return error
      let run: Snapshot
      try {
        run = {
          id: crypto.randomUUID(),
          at: new Date().toISOString(),
          scenario,
          parameters: { ...parameters },
          inputs: items.map(item => item.name + ' · ' + item.id),
          result: evaluate(items, parameters),
        }
      } catch {
        return '演算未完成，请检查当前输入和参数。'
      }
      pending = undefined
      const saved = commit({ ...current, runs: [run, ...current.runs] })
      if (saved) {
        pending = run
        notify()
        return saved + '本次结果已在页面给出，但未保存；重开前可在下方选择保留哪份试讲。'
      }
      return ''
    },
    replace(runId: string) {
      if (current.role === 'reader') return '访客仅可查看已有结论。'
      if (!pending) return '没有待保存的演算。'
      if (!current.runs.some(run => run.id === runId)) return '这份演算记录已经不存在。'
      if (current.handoffs.some(handoff => handoff.runId === runId)) return '已签发的讲义不能替换。'
      const runs = current.runs.map(run => run.id === runId ? { ...pending!, id: runId } : run)
      const error = commit({ ...current, runs })
      if (error) return error
      pending = undefined
      notify()
      return ''
    },
    discardPending() {
      if (!pending) return ''
      pending = undefined
      notify()
      return ''
    },
    sign(runId: string, note: string) {
      if (current.role !== 'reviewer') return '请切换到复核员后签发。'
      if (!note.trim()) return '请填写交接说明。'
      if (!current.runs.some(run => run.id === runId)) return '这份演算记录已经不存在。'
      if (current.handoffs.some(handoff => handoff.runId === runId)) return '这份记录已签发。'
      const handoffs = [{ runId, at: new Date().toISOString(), note: note.trim() }, ...current.handoffs]
      return commit({ ...current, handoffs })
    },
  }
}

export const workspace = createWorkspace()
