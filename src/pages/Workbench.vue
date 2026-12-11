<script setup lang="ts">
import { computed, ref } from 'vue'
import { meta } from '../core/workspace'
import { controls, scenarios } from '../domain/controls'
import type { Snapshot } from '../core/types'
import { useWorkspace, workspace } from '../store'
import FieldInput from '../components/FieldInput.vue'
import ResultPanel from '../components/ResultPanel.vue'
import ScenarioPicker from '../components/ScenarioPicker.vue'
import SectionHead from '../components/SectionHead.vue'

const app = useWorkspace()
const scenarioIndex = ref(0)
const values = ref({ ...scenarios[0].values })
const excluded = ref<string[]>([])
const error = ref('')
const decision = ref('')
const pending = computed(() => app.pending)
const run = computed(() => pending.value ?? app.state.runs[0])
const unsigned = computed(() => app.state.runs.filter(row => !app.state.handoffs.some(handoff => handoff.runId === row.id)))
function label(row: Snapshot) {
  return `${row.parameters.rpm} 转·${row.scenario}`
}
function choose(index: number) {
  scenarioIndex.value = index
  values.value = { ...scenarios[index].values }
  error.value = ''
}
function toggle(id: string) {
  excluded.value = excluded.value.includes(id) ? excluded.value.filter(value => value !== id) : [...excluded.value, id]
}
function submit() {
  decision.value = ''
  const selected = app.state.items.filter(item => !excluded.value.includes(item.id)).map(item => item.id)
  error.value = workspace.run(values.value, scenarios[scenarioIndex.value].name, selected)
}
function replace(id: string) {
  if (!pending.value) return
  const kept = label(pending.value)
  error.value = workspace.replace(id)
  if (!error.value) decision.value = `已把原试讲位置换成本次结果。重开后还能看：${kept}。`
}
function keepOriginal() {
  const kept = unsigned.value[0] ? label(unsigned.value[0]) : ''
  error.value = workspace.discardPending()
  if (!error.value) decision.value = kept ? `已放弃本次未保存的演算。重开后还能看：${kept}。` : '已放弃本次未保存的演算。'
}
</script>

<template>
  <main>
    <SectionHead :title="meta.modules[2]" hint="选择方案与输入记录，生成可以复核的结果。" />
    <div class="work-grid">
      <div class="result-stack">
        <form class="panel" novalidate @submit.prevent="submit">
          <h2>演算方案</h2><ScenarioPicker :active="scenarioIndex" @choose="choose" />
          <div class="form-grid compact">
            <FieldInput v-for="field in controls" :key="field.key" :field="field" :value="values[field.key] ?? ''"
              @change="values[field.key] = $event" />
          </div>
          <fieldset class="checklist"><legend>输入记录</legend>
            <label v-for="item in app.state.items" :key="item.id"><input type="checkbox" :checked="!excluded.includes(item.id)" @change="toggle(item.id)" />{{ item.name }}</label>
          </fieldset>
          <div class="actions"><AppButton primary type="submit" :disabled="app.state.role === 'reader'">{{ meta.action }}</AppButton>
            <RouterLink v-if="app.state.runs.length >= 2" class="app-link" to="/compare">{{ meta.modules[4] }}</RouterLink>
            <RouterLink v-if="run" class="app-link" to="/handoff">转到{{ meta.modules[3] }}</RouterLink>
          </div>
          <p v-if="error" class="feedback" role="alert">{{ error }}</p>
        </form>
        <section v-if="pending" class="panel keep-panel" data-testid="unsaved-run" aria-live="polite">
          <h2>存储已满，本次演算未保存</h2>
          <p>右侧为本次 {{ label(pending) }} 的读数，投影以本次结果为准；但浏览器存储空间已满，这份演算没有存入，照现在这样重开后将丢失。</p>
          <p v-if="unsigned.length">两份试讲课后只留一份：保留原试讲，重开后还能看 {{ label(unsigned[0]) }}；把原试讲位置换成本次结果，重开后就能看 {{ label(pending) }}。</p>
          <p v-else>当前没有可替换的未签发试讲，请按提示释放存储空间后重新演算。</p>
          <div class="actions action-row">
            <AppButton v-for="row in unsigned" :key="row.id" primary @click="replace(row.id)">把「{{ label(row) }}」换成 {{ label(pending) }}</AppButton>
            <AppButton v-if="unsigned.length" @click="keepOriginal">保留 {{ label(unsigned[0]) }}</AppButton>
          </div>
        </section>
        <p v-if="decision" class="signed-note" data-testid="keep-decision">{{ decision }}</p>
        <p v-if="unsigned.length && !pending" class="keep-line" data-testid="keep-after-reopen">重开后还能看：{{ label(unsigned[0]) }}（未签发的试讲）；{{ app.state.handoffs.length }} 份已签发讲义的交接说明不受影响。</p>
      </div>
      <ResultPanel v-if="run" :result="run.result" />
      <section v-else class="panel"><h2>等待演算</h2><p>{{ meta.method }}</p></section>
    </div>
  </main>
</template>
