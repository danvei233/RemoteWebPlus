<script setup lang="ts">
import { ref, onMounted, onUnmounted, watch, nextTick } from 'vue'
import { Terminal } from '@xterm/xterm'
import { FitAddon } from '@xterm/addon-fit'
import '@xterm/xterm/css/xterm.css'
import { demoShell } from '../lib/shell'
import { terminalGestures } from '../lib/terminalGestures'
import { localTarget } from '../lib/target'
import { usesTouchInput } from '../lib/inputDevice'
const props = defineProps<{
  host: string
  visible: boolean
  font: number
  clipboard: boolean
  select: boolean
}>()
const emit = defineEmits<{
  close: []
  keyboard: []
  font: [number]
  data: [string]
  notice: [string]
}>()
const root = ref<HTMLElement>()
const term = new Terminal({
  theme: {
    background: '#14162a',
    foreground: '#2cb77a',
    cursor: '#27ae72',
    cursorAccent: '#15172b',
    selectionBackground: '#327963',
  },
  fontFamily: 'Consolas, "Liberation Mono", monospace',
  fontSize: props.font,
  lineHeight: 1.24,
  scrollback: 2500,
  cursorInactiveStyle: 'block',
  cursorBlink: false,
  allowProposedApi: false,
  allowTransparency: false,
  scrollOnUserInput: true,
})
const fit = new FitAddon()
term.loadAddon(fit)
let channel: WebSocket | undefined
let subscription: { dispose: () => void } | undefined
let input: (v: string) => void = () => {}
let alive = true
function send(d: string) {
  input(d)
}
function focus() {
  if (
    props.visible &&
    !usesTouchInput() &&
    !document.activeElement?.matches('textarea[data-ime]')
  )
    term.focus()
}
function copy() {
  if (!props.clipboard) return emit('notice', 'Clipboard is disabled')
  const text = term.getSelection()
  if (!text) return emit('notice', 'Select text first')
  if (!navigator.clipboard) return emit('notice', 'Clipboard unavailable')
  navigator.clipboard.writeText(text).then(
    () => emit('notice', 'Copied'),
    () => emit('notice', 'Clipboard unavailable'),
  )
}
function paste(value: string) {
  term.paste(value)
}
defineExpose({ send, focus, copy, paste })
function resize() {
  if (root.value?.clientWidth && root.value.clientHeight) fit.fit()
}
const observer = new ResizeObserver(resize)
function connect() {
  if (!localTarget) {
    input = demoShell(
      (s) => term.write(s),
      () => emit('close'),
      props.host,
      () => term.cols,
    )
    return
  }
  term.writeln('Connecting to ' + localTarget + ' ...')
  const socket = (channel = new WebSocket(
    new URL('./ssh', location.href).href.replace(/^http/, 'ws'),
  ))
  socket.binaryType = 'arraybuffer'
  const size = () => {
    if (socket.readyState === WebSocket.OPEN)
      socket.send(JSON.stringify({ cols: term.cols, rows: term.rows }))
  }
  subscription?.dispose()
  subscription = term.onResize(size)
  socket.onopen = size
  socket.onmessage = (e) => {
    if (typeof e.data === 'string') {
      if (e.data === 'ready') {
        term.reset()
        input = (d) => {
          if (socket.readyState === 1) socket.send(new TextEncoder().encode(d))
        }
      } else term.writeln(e.data)
    } else term.write(new Uint8Array(e.data))
  }
  socket.onclose = () => {
    if (!alive) return
    term.writeln('\r\nDisconnected. Press Enter to reconnect.')
    input = (d) => {
      if (d === '\r') {
        input = () => {}
        connect()
      }
    }
  }
}
function guard(e: Event) {
  if (!props.clipboard) {
    e.stopImmediatePropagation()
    e.preventDefault()
    emit('notice', 'Clipboard is disabled')
  }
}
onMounted(() => {
  term.open(root.value!)
  if (term.textarea) term.textarea.inputMode = 'none'
  resize()
  connect()
  term.onData((d) => emit('data', d))
  observer.observe(root.value!)
  focus()
})
watch(
  () => props.font,
  (n) => {
    term.options.fontSize = n
    resize()
  },
)
watch(
  () => props.visible,
  async (v) => {
    if (v) {
      await nextTick()
      resize()
      focus()
    } else {
      gestures.reset()
      term.blur()
    }
  },
)
onUnmounted(() => {
  alive = false
  observer.disconnect()
  channel?.close()
  term.dispose()
})
const gestures = terminalGestures(
  () => props.font,
  (size) => emit('font', size),
  (lines) => term.scrollLines(lines),
  () => emit('keyboard'),
)
function gesture(e: PointerEvent) {
  if (props.select || e.pointerType !== 'touch') return
  e.preventDefault()
  e.stopPropagation()
  const point = { x: e.clientX, y: e.clientY }
  if (e.type === 'pointerdown') {
    const target = e.currentTarget as HTMLElement
    if (e.isTrusted) target.setPointerCapture(e.pointerId)
    gestures.begin(e.pointerId, point)
  } else if (e.type === 'pointermove') gestures.move(e.pointerId, point)
  else gestures.end(e.pointerId, point, e.type !== 'pointerup')
}
watch(
  () => props.select,
  () => gestures.reset(),
)
</script>
<template>
  <div
    class="pane"
    data-ime
    :class="{ touching: !select }"
    @paste.capture="guard"
    @copy.capture="guard"
    @pointerdown.capture="gesture"
    @pointermove.capture="gesture"
    @pointerup.capture="gesture"
    @pointercancel.capture="gesture"
    @lostpointercapture.capture="gesture"
  >
    <div class="terminalRoot" ref="root" />
    <div v-if="!select" class="glass" @mousedown.prevent />
  </div>
</template>
<style scoped>
.pane {
  flex: 1;
  min-height: 0;
  background: #14162a;
  position: relative;
  overflow: hidden;
}
.terminalRoot {
  position: absolute;
  inset: 4px 0 1px 6px;
  user-select: text;
  -webkit-user-select: text;
}
.terminalRoot :deep(.xterm) {
  height: 100%;
}
.terminalRoot :deep(.xterm-viewport) {
  background-color: #14162a;
  scrollbar-width: none;
  overflow-x: hidden;
}
.terminalRoot :deep(.xterm-viewport::-webkit-scrollbar) {
  display: none;
}
.terminalRoot :deep(.xterm-screen) {
  text-align: left;
}
.touching {
  touch-action: none;
}
.glass {
  display: none;
}
@media (pointer: coarse) {
  .glass {
    display: block;
    position: absolute;
    inset: 0;
    touch-action: none;
  }
}
</style>
