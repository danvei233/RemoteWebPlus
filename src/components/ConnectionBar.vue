<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from 'vue'
import { ZoomIn, ZoomOut } from 'lucide-vue-next'
import Glyph from './Glyph.vue'
import { barFraction, limit } from '../lib/session'

const props = defineProps<{
  width: number
  zoomed: boolean
  keyboard: boolean
}>()
const emit = defineEmits<{ zoom: []; switcher: []; keyboard: []; reveal: [] }>()
const bar = ref<HTMLElement>()
const barWidth = ref(135)
const ratio = ref(0.5)
const grabbed = ref(false)
const folded = ref(false)
const travel = computed(() => Math.max(0, props.width - barWidth.value - 8))
const position = computed(() => 4 + ratio.value * travel.value)
const observer = new ResizeObserver(() => {
  if (bar.value?.offsetWidth) barWidth.value = bar.value.offsetWidth
})
onMounted(() => {
  observer.observe(bar.value!)
  window.addEventListener('blur', reset)
})
onUnmounted(() => {
  observer.disconnect()
  window.removeEventListener('blur', reset)
})

let active: number | undefined
let startX = 0,
  startY = 0,
  initial = 0.5
let axis: 'x' | 'y' | undefined
let grip = false
type Contact = Pick<PointerEvent, 'pointerId' | 'clientX' | 'clientY'>
let fallbackId: number | undefined
function onTouch(e: TouchEvent) {
  if (e.type === 'touchcancel') {
    if (fallbackId !== undefined) reset()
    return
  }
  if (e.type === 'touchstart' && active === undefined) {
    fallbackId = e.changedTouches[0]?.identifier
    if (fallbackId === undefined) return
    const touch = e.changedTouches[0]
    start(
      { pointerId: fallbackId, clientX: touch.clientX, clientY: touch.clientY },
      e.target,
    )
    return
  }
  if (fallbackId === undefined) return
  const t = Array.from(e.changedTouches).find(
    (t) => t.identifier === fallbackId,
  )
  if (!t) return
  const point = {
    pointerId: fallbackId,
    clientX: t.clientX,
    clientY: t.clientY,
  }
  if (e.type === 'touchmove') drag(point)
  if (e.type === 'touchend') {
    end(point)
    fallbackId = undefined
  }
}
function start(e: Contact, target: EventTarget | null) {
  active = e.pointerId
  startX = e.clientX
  startY = e.clientY
  initial = ratio.value
  axis = undefined
  grip = target instanceof Element && !!target.closest('.grip')
}
function begin(e: PointerEvent) {
  if (e.pointerType === 'mouse' && e.button !== 0) return
  if (active !== undefined && !e.isPrimary) return
  reset()
  start(e, e.target)
  const target = e.target as Element
  const el = target.closest('button') ?? (e.currentTarget as HTMLElement)
  try {
    el.setPointerCapture(e.pointerId)
  } catch {
    // Some embedded browsers only provide implicit capture.
  }
}
function drag(e: Contact) {
  if (active !== e.pointerId) return
  const dx = e.clientX - startX
  const dy = e.clientY - startY
  if (!axis && Math.max(Math.abs(dx), Math.abs(dy)) >= 6)
    axis = Math.abs(dy) > Math.abs(dx) ? 'y' : 'x'
  if (axis === 'x' && (grip || folded.value)) {
    grabbed.value = true
    ratio.value = barFraction(initial, dx, travel.value)
  }
}
function reset() {
  fallbackId = undefined
  axis = undefined
  grip = false
  active = undefined
  grabbed.value = false
}
function cancel(e: PointerEvent) {
  if (active === e.pointerId) reset()
}
function end(e: Contact) {
  if (active !== e.pointerId) return
  drag(e)
  active = undefined
  grabbed.value = false
  const dy = e.clientY - startY
  if (axis === 'y') {
    if (dy <= -11) folded.value = true
    if (dy >= 11) folded.value = false
  }
}
// Let the button's native click open the switcher. Changing the view on
// pointerup can send the following touch-generated click to a different page.
function blockSwipeClick(e: MouseEvent) {
  const swiped = axis !== undefined
  reset()
  if (swiped && e.detail) {
    e.preventDefault()
    e.stopPropagation()
  }
}
function nudge(direction: number) {
  ratio.value = limit(
    ratio.value + (direction * 24) / Math.max(1, travel.value),
    0,
    1,
  )
}
</script>
<template>
  <div
    class="connection"
    ref="bar"
    :class="{ grabbed, folded }"
    :style="{ transform: 'translate3d(' + position + 'px,0,0)' }"
    data-fullscreen-reveal
    @touchstart="onTouch"
    @touchmove="onTouch"
    @touchend="onTouch"
    @touchcancel="onTouch"
    @pointerdown="begin"
    @pointermove="drag"
    @pointerup="end"
    @pointercancel="cancel"
    @lostpointercapture="cancel"
    @click.capture="blockSwipeClick"
    @click.self="emit('reveal')"
    @mousedown.prevent
    @contextmenu.prevent
    @keydown.up.prevent.stop="folded = true"
    @keydown.down.prevent.stop="folded = false"
  >
    <button
      class="tool"
      :inert="folded"
      :aria-label="zoomed ? '缩小' : '放大'"
      @click="emit('zoom')"
    >
      <component
        :is="zoomed ? ZoomOut : ZoomIn"
        :size="27"
        :stroke-width="1.9"
      />
    </button>
    <button
      class="tool grip"
      data-fullscreen-reveal
      :inert="folded"
      aria-label="Windows · 会话切换"
      title="轻点切换会话，左右拖动移位，上滑收起"
      @click.stop="emit('switcher')"
      @keydown.left.prevent.stop="nudge(-1)"
      @keydown.right.prevent.stop="nudge(1)"
    >
      <Glyph name="win" :size="22" />
    </button>
    <button
      class="tool"
      :inert="folded"
      aria-label="键盘"
      data-ime
      :aria-expanded="keyboard"
      @click="emit('keyboard')"
    >
      <Glyph name="keyboard" :size="30" />
    </button>
    <button
      v-if="folded"
      class="handle"
      aria-label="展开控制栏"
      title="轻点或下滑展开，左右拖动移位"
      @click="folded = false"
      @keydown.left.prevent.stop="nudge(-1)"
      @keydown.right.prevent.stop="nudge(1)"
    />
  </div>
</template>
<style scoped>
.connection {
  --radius: 12px;
  position: absolute;
  top: calc(var(--edge-top) + clamp(5px, 1.1vmin, 12px));
  left: 0;
  z-index: 4;
  display: flex;
  padding: 0 3px;
  color: #242424;
  touch-action: none;
  user-select: none;
  will-change: transform;
}
/* Only the visible shell contracts. Its center stays put, even at the edges. */
.connection::before {
  content: '';
  position: absolute;
  pointer-events: none;
  inset: 0;
  border-radius: var(--radius);
  background: #f5f5f5f2;
  backdrop-filter: blur(9px);
  box-shadow:
    0 1px 3px #10172221,
    0 4px 14px #10172229,
    inset 0 0 0 1px #141a2410;
  transition:
    inset 165ms cubic-bezier(0.22, 0.76, 0.2, 1),
    border-radius 160ms,
    box-shadow 130ms;
}
button {
  display: grid;
  place-items: center;
  touch-action: none;
}
.tool {
  width: 43px;
  height: 37px;
  position: relative;
  transition:
    opacity 115ms 50ms,
    transform 165ms cubic-bezier(0.22, 0.76, 0.2, 1);
}
/* Keep the entire highlighted area of the center button interactive. */
.tool::before {
  content: '';
  pointer-events: none;
  position: absolute;
  inset: 0;
  transition: background-color 100ms;
}
.tool:first-child::before {
  left: -3px;
  border-radius: var(--radius) 0 0 var(--radius);
}
.tool:nth-child(3)::before {
  right: -3px;
  border-radius: 0 var(--radius) var(--radius) 0;
}
.grip {
  color: #050505;
  cursor: grab;
}
button :deep(svg) {
  pointer-events: none;
}
.folded {
  pointer-events: none;
}
.folded::before {
  inset: 0 calc(50% - 34px) calc(100% - 15px);
  border-radius: 20px;
}
.folded .tool {
  opacity: 0;
  transform: translateY(-9px) scale(0.72);
  transition:
    opacity 75ms,
    transform 125ms;
  pointer-events: none;
}
.handle {
  pointer-events: auto;
  position: absolute;
  left: calc(50% - 40px);
  width: 80px;
  top: -4px;
  height: 32px;
  border-radius: 16px;
}
.handle::before {
  content: '';
  position: absolute;
  top: 9.5px;
  width: 44px;
  height: 4px;
  background: #35373b;
  border-radius: 10px;
  pointer-events: none;
  animation: lineIn 140ms ease-out;
}
@keyframes lineIn {
  from {
    opacity: 0;
    transform: scaleX(0.45);
  }
}
.grabbed button {
  cursor: grabbing;
}
.grabbed::before {
  box-shadow:
    0 2px 5px #0002,
    0 6px 18px #0003;
}
@media (hover: hover) {
  .tool:hover::before {
    background: #10172219;
  }
  .handle:hover::before {
    background: #1468b8;
  }
}
.tool:active::before {
  background: #10172228;
}
@media (min-width: 750px) and (min-height: 540px) {
  .connection {
    top: calc(var(--edge-top) + 14px);
    --radius: 14px;
  }
  .tool {
    width: 54px;
    height: 46px;
  }
  .tool :deep(svg) {
    transform: scale(1.12);
  }
}
@media (prefers-reduced-motion: reduce) {
  .connection::before,
  .tool,
  .folded .tool,
  .tool::before {
    transition: none;
  }
  .handle::before {
    animation: none;
  }
}
</style>
