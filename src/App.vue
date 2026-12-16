<script setup lang="ts">
import { ref, computed, watch, onUnmounted } from 'vue'
import {
  House,
  Pointer,
  Mouse,
  X,
  Plus,
  MoreHorizontal,
  Settings,
  Check,
  ChevronDown,
  ChevronLeft,
  PenLine,
  Trash2,
  Power,
  WifiOff,
  RefreshCw,
  SquareTerminal,
  Volume2,
} from 'lucide-vue-next'
import { Switch } from '@/components/ui/switch'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import Glyph from './components/Glyph.vue'
import TerminalSession from './components/TerminalSession.vue'
import { sessionPolicy } from './lib/keyboardDock'
import { usesTouchInput } from './lib/inputDevice'
import { localTarget } from './lib/target'
import {
  fullscreen,
  installFullscreen,
  fullscreenMessage,
} from './lib/fullscreen'
import AboutRemote from './components/AboutRemote.vue'
import Session from './components/Session.vue'
import ConnectionScreen from './components/ConnectionScreen.vue'
import { connectionCycle, newActivityId } from './lib/connection'

import {
  defaults as baseDefaults,
  linux,
  upgradeDevices,
  type Device,
  type RemoteInput,
  type Mode,
} from './lib/session'
// The default affects new connections only. Respect saved per-device choices.
const defaults: Device = { ...baseDefaults, mode: usesTouchInput() ? 'mouse' : 'touch' }
type Page =
  | 'desktop'
  | 'sessions'
  | 'home'
  | 'settings'
  | 'resolution'
  | 'connecting'
  | 'error'
const sessionRefs = new Map<string, InstanceType<typeof Session>>()
function attach(id: string, el: unknown) {
  if (el) sessionRefs.set(id, el as InstanceType<typeof Session>)
  else sessionRefs.delete(id)
}
function thumbnail(el: unknown, id: string) {
  if (!(el instanceof HTMLElement)) return
  const snap = sessionRefs.get(id)?.snapshot()
  if (!snap) return
  el.replaceChildren(snap.node)
  const rows = snap.node.querySelector('.rows')
  if (rows) {
    rows.scrollTop = snap.scroll
    rows.scrollLeft = snap.left
  }
}
const storage = 'remotewebplus.demo.devices.v1'
const persistenceError = ref(false)
function persist(list: Device[]) {
  try {
    localStorage.setItem(storage, JSON.stringify(list))
    persistenceError.value = false
  } catch {
    persistenceError.value = true
  }
}
function initialFont() {
  try {
    const n = Number(localStorage.getItem('terminal.size'))
    if (Number.isInteger(n) && n >= 8 && n <= 26) return n
  } catch {}
  return innerWidth < 600 ? 10 : 14
}
const defaultFont = initialFont()
function load(): Device[] {
  try {
    const data = JSON.parse(localStorage.getItem(storage) || 'null')
    if (Array.isArray(data)) return upgradeDevices(data)
  } catch {}
  return [
    { ...defaults, name: 'Windows Demo' },
    { ...linux },
    {
      ...defaults,
      id: 'offline',
      host: 'offline.example.invalid',
      name: 'Offline PC',
      offline: true,
    },
  ]
}
const devices = ref(
  load().map((d) => {
    if (d.protocol === 'ssh') d.fontSize ??= defaultFont
    return d
  }),
)
const startSSH =
  !localTarget && new URLSearchParams(location.search).get('view') === 'ssh'
const active = ref(
    (startSSH ? devices.value.find((d) => d.protocol === 'ssh')?.id : null) ||
      devices.value.find((d) => !d.offline && d.protocol === 'rdp')?.id ||
      '',
  ),
  opened = ref<string[]>([])
const sessions = computed(() =>
  devices.value.filter((d) => opened.value.includes(d.id)),
)
const page = ref<Page>('home'),
  tab = ref('devices'),
  options = ref(''),
  draft = ref({ ...defaults }),
  returnPage = ref<Page>('home')
const current = computed(() => devices.value.find((d) => d.id === active.value))
const activityId = ref(''),
  custom = ref(false),
  customW = ref('1604'),
  customH = ref('768'),
  expanded = ref(true)
const sizes = [
  'auto',
  '800x600',
  '1024x768',
  '1280x720',
  '1280x800',
  '1366x768',
  '1604x768',
  '1600x900',
  '1920x1080',
  '2560x1440',
  '3840x2160',
]
const valid = computed(() =>
  [customW.value, customH.value].every(
    (n) => Number.isInteger(+n) && +n >= 320 && +n <= 8192,
  ),
)
const attempt = ref(0)
const pendingDevice = ref<Device>()
const cycle = connectionCycle(
  (n) => (attempt.value = n),
  () => {
    const d = pendingDevice.value
    pendingDevice.value = undefined
    if (!d || page.value !== 'connecting') return
    if (d.offline) {
      page.value = 'error'
      return
    }
    if (!opened.value.includes(d.id)) opened.value.push(d.id)
    resume(d)
  },
  () => navigator.onLine !== false,
)
function networkLost() {
  if (page.value === 'desktop' && current.value?.protocol === 'rdp')
    connect(current.value, true)
}
function cancelConnection() {
  const id = pendingDevice.value?.id
  const wasRetry = attempt.value > 0
  home()
  if (wasRetry && id) disconnect(id)
}
const touchDevice = matchMedia('(pointer:coarse)')
const immersive = matchMedia('(display-mode: fullscreen)')
const cutout = ref('')
// Keep native resize stable across fullscreen, focus and keyboard swaps.
// Only the explicit overlay comparison takes ownership of the document policy.
const allowOverlay =
  new URLSearchParams(location.search).get('imeMode') === 'overlay'
watch(
  () => Boolean(cutout.value) && page.value === 'desktop',
  (active) => {
    const eligible =
      active &&
      allowOverlay &&
      window.top === window &&
      window.isSecureContext &&
      usesTouchInput()
    const keyboard = (
      navigator as Navigator & {
        virtualKeyboard?: { overlaysContent?: boolean }
      }
    ).virtualKeyboard
    sessionPolicy.set(eligible, keyboard)
  },
  { immediate: true, flush: 'sync' },
)
function updateSafeArea() {
  const mobile = touchDevice.matches || navigator.maxTouchPoints > 0
  const landscape =
    window.screen.orientation?.type.startsWith('landscape') ??
    window.screen.width > window.screen.height
  cutout.value =
    mobile && (fullscreen.value || immersive.matches)
      ? landscape
        ? 'cutout-landscape'
        : 'cutout-portrait'
      : ''
}
watch(fullscreen, updateSafeArea, { immediate: true })
window.addEventListener('resize', updateSafeArea)
window.screen.orientation?.addEventListener('change', updateSafeArea)
immersive.addEventListener('change', updateSafeArea)
const release = installFullscreen(
  () =>
    page.value === 'connecting' ||
    page.value === 'desktop' ||
    page.value === 'sessions' ||
    page.value === 'home',
)
let audioContext: AudioContext | undefined
const soundError = ref('')
async function testSound() {
  try {
    const context = (audioContext ??= new AudioContext())
    await context.resume()
    const osc = context.createOscillator(),
      gain = context.createGain(),
      t = context.currentTime
    osc.frequency.setValueAtTime(523, t)
    osc.frequency.setValueAtTime(659, t + 0.14)
    gain.gain.setValueAtTime(0, t)
    gain.gain.linearRampToValueAtTime(0.1, t + 0.025)
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.52)
    osc.connect(gain).connect(context.destination)
    osc.start(t)
    osc.stop(t + 0.54)
    soundError.value = ''
  } catch {
    soundError.value = 'Audio playback unavailable'
  }
}
function name(d: Device) {
  return d.name || d.host
}
function format(res: string) {
  return res === 'auto' ? 'Match this device' : res.replace('x', ' x ')
}
function home() {
  cycle.cancel()
  pendingDevice.value = undefined
  options.value = ''
  page.value = 'home'
}
function overview() {
  tab.value = 'devices'
  page.value = 'sessions'
}
function resume(d: Device) {
  active.value = d.id
  page.value = 'desktop'
  options.value = ''
}
function connect(d: Device, reconnecting = false) {
  if (!reconnecting && opened.value.includes(d.id)) return resume(d)
  if (d.protocol === 'ssh') {
    if (!opened.value.includes(d.id)) opened.value.push(d.id)
    return resume(d)
  }
  options.value = ''
  activityId.value = newActivityId()
  pendingDevice.value = d
  page.value = 'connecting'
  cycle.start(reconnecting)
}
function disconnect(id?: string) {
  opened.value = id ? opened.value.filter((i) => i !== id) : []
  if (!opened.value.includes(active.value)) active.value = opened.value[0] || ''
  options.value = ''
  if (!opened.value.length) home()
}
function mode(m: Mode) {
  if (current.value) {
    current.value.mode = m
    page.value = 'desktop'
  }
}
function edit(d?: Device) {
  options.value = ''
  returnPage.value = page.value
  draft.value = d ? { ...d } : { ...defaults, id: '', host: '' }
  page.value = 'settings'
}
function save() {
  if (!draft.value.host.trim()) return
  const d = {
    ...draft.value,
    host: draft.value.host.trim(),
    name: draft.value.name.trim(),
  }
  if (!d.id) {
    d.id = Date.now().toString()
    devices.value.push(d)
  } else devices.value = devices.value.map((p) => (p.id === d.id ? d : p))
  page.value = returnPage.value
}
function remove(id: string) {
  disconnect(id)
  devices.value = devices.value.filter((d) => d.id !== id)
}
function setProtocol(type: Device['protocol']) {
  draft.value.protocol = type
  if (type === 'ssh') draft.value.fontSize ??= defaultFont
  draft.value.host = type === 'ssh' ? localTarget || linux.host : ''
}
function closeTerminal(id: string) {
  disconnect(id)
  home()
}
function display() {
  custom.value = !sizes.includes(draft.value.resolution)
  if (custom.value)
    [customW.value, customH.value] = draft.value.resolution.split('x')
  page.value = 'resolution'
}
function applySize() {
  if (custom.value && !draft.value.dynamic) {
    if (!valid.value) return
    draft.value.resolution = customW.value + 'x' + customH.value
  }
  page.value = 'settings'
}
function send(deviceId: string, event: RemoteInput) {
  window.dispatchEvent(
    new CustomEvent('remote-input', { detail: { deviceId, ...event } }),
  )
}
watch(devices, persist, { deep: true })
function escape(e: KeyboardEvent) {
  if (e.key !== 'Escape' || e.defaultPrevented) return
  if (page.value === 'resolution') page.value = 'settings'
  else if (page.value === 'settings') page.value = returnPage.value
  else if (page.value === 'sessions') page.value = 'desktop'
  else if (page.value === 'home' && opened.value.length) page.value = 'desktop'
  else if (page.value === 'connecting') cancelConnection()
  else if (page.value === 'error') home()
}
window.addEventListener('keydown', escape)
window.addEventListener('offline', networkLost)
window.addEventListener('online', cycle.online)
if (current.value && !localTarget && new URLSearchParams(location.search).get('view') !== 'devices')
  connect(current.value)
onUnmounted(() => {
  sessionPolicy.set(false)
  release()
  window.removeEventListener('resize', updateSafeArea)
  window.screen.orientation?.removeEventListener('change', updateSafeArea)
  immersive.removeEventListener('change', updateSafeArea)
  void audioContext?.close()
  cycle.cancel()
  window.removeEventListener('offline', networkLost)
  window.removeEventListener('online', cycle.online)
  window.removeEventListener('keydown', escape)
})
function chooseResolution(s: string) {
  draft.value.resolution = s
  custom.value = false
}
</script>
<template>
  <main :class="cutout">
    <div
      class="notice fullscreenMessage"
      v-if="fullscreenMessage"
      role="status"
    >
      {{ fullscreenMessage }}
    </div>
    <div v-if="persistenceError" class="notice storage-error" role="alert">
      浏览器无法保存设置，本次更改仅在当前页面有效。
      <button @click="persist(devices)">重试</button>
      <button @click="persistenceError = false" aria-label="关闭提示">
        <X :size="16" />
      </button>
    </div>
    <TerminalSession
      v-for="d in sessions.filter((d) => d.protocol === 'ssh')"
      :key="d.id"
      v-show="page === 'desktop' && d.id === active"
      :device="d"
      :visible="page === 'desktop' && d.id === active"
      @home="home"
      @switcher="overview"
      @close="closeTerminal(d.id)"
      @font="d.fontSize = $event"
    />
    <Session
      :mobile-fullscreen="!!cutout"
      v-for="d in sessions.filter((d) => d.protocol === 'rdp')"
      v-show="page === 'desktop' && d.id === active"
      :key="d.id"
      :device="d"
      :visible="page === 'desktop' && d.id === active"
      @switcher="overview"
      :ref="(el) => attach(d.id, el)"
      @remote="send(d.id, $event)"
    />
    <section class="overview" v-if="page === 'sessions'">
      <header>
        <button aria-label="主页" title="主页" @click="home"><House /></button>
        <button
          v-if="current?.protocol !== 'ssh'"
          aria-label="直接触控"
          title="直接触控"
          :class="{ blue: current?.mode === 'touch' }"
          @click="mode('touch')"
        >
          <Pointer />
        </button>
        <button
          v-if="current?.protocol !== 'ssh'"
          aria-label="悬浮鼠标"
          title="悬浮鼠标"
          :class="{ blue: current?.mode === 'mouse' }"
          @click="mode('mouse')"
        >
          <Mouse />
        </button>
        <Tabs v-model="tab"
          ><TabsList
            ><TabsTrigger value="devices">Devices</TabsTrigger
            ><TabsTrigger value="apps">Apps</TabsTrigger></TabsList
          ></Tabs
        >
        <Button variant="ghost" class="done" @click="page = 'desktop'"
          >DONE</Button
        >
      </header>
      <div class="tray">
        <template v-if="tab === 'devices'">
          <div
            v-for="d in sessions"
            :key="d.id"
            class="thumb"
            :class="{ current: active === d.id }"
          >
            <button
              class="thumbFace"
              @click="resume(d)"
              @contextmenu.prevent="edit(d)"
            >
              <div v-if="d.protocol === 'ssh'" class="preview terminalCard">
                <SquareTerminal :size="32" />
              </div>
              <div v-else class="preview">
                <div
                  aria-hidden="true"
                  inert
                  :ref="(el) => thumbnail(el, d.id)"
                ></div>
              </div>
              <span>{{ name(d) }}</span>
            </button>
            <button
              class="editThumb"
              :aria-label="'修改 ' + name(d) + ' 的设置'"
              title="修改设置"
              @click.stop="edit(d)"
            >
              <PenLine :size="16" /> 编辑
            </button>
            <button
              class="closeThumb"
              aria-label="断开设备"
              @click="disconnect(d.id)"
            >
              <X :size="18" />
            </button></div
        ></template>
        <p v-else>No active apps</p>
      </div>
      <footer>
        <Button variant="ghost" @click="disconnect()"
          >DISCONNECT ALL DEVICES</Button
        >
      </footer>
    </section>
    <section
      class="home sheet"
      v-else-if="page === 'home' || (page === 'connecting' && !attempt)"
      :inert="page !== 'home'"
      @click="options = ''"
    >
      <div class="homeTop">
        <h1>Devices</h1>
        <AboutRemote/>
        <button v-if="sessions.length" aria-label="返回会话" @click="overview">
          <Glyph name="win" :size="22" /></button
        ><button aria-label="设置" @click="edit(current || devices[0])">
          <Settings /></button
        ><button aria-label="添加电脑" @click="edit()"><Plus /></button>
      </div>
      <button class="category" @click="expanded = !expanded">
        <ChevronDown :class="{ collapsed: !expanded }" />PCs &amp; SSH
      </button>
      <div class="cards" v-if="expanded">
        <div class="pc" v-for="d in devices" :key="d.id">
          <button
            class="pcFace"
            @click="connect(d)"
            @contextmenu.prevent.stop="options = d.id"
          >
            <div v-if="d.protocol === 'ssh'" class="wallpaper terminalCard">
              <SquareTerminal :size="36" :stroke-width="1.6" />
            </div>
            <div v-else class="wallpaper" :class="{ offline: d.offline }">
              <WifiOff v-if="d.offline" :size="30" />
            </div>
            <div class="pcName">
              <strong>{{ name(d) }}</strong><span>{{
                d.protocol === 'ssh'
                  ? (localTarget || 'SSH · Demo') +
                    (opened.includes(d.id) ? ' · Open' : '')
                  : d.offline
                    ? 'Offline'
                    : opened.includes(d.id)
                      ? 'Connected'
                      : 'PC'
              }}</span>
            </div>
          </button>
          <button class="editCard" :aria-label="'编辑 ' + name(d) + ' 的设置'" @click.stop="edit(d)">
            <PenLine :size="16"/>编辑
          </button>
          <button
            aria-label="更多选项"
            class="more"
            @click.stop="options = options === d.id ? '' : d.id"
          >
            <MoreHorizontal />
          </button>
          <div class="pcMenu" v-if="options === d.id">
            <button @click="edit(d)"><PenLine />Edit</button>
            <button
              v-if="opened.includes(d.id) && d.protocol === 'rdp'"
              @click="connect(d, true)"
            >
              <RefreshCw />Reconnect
            </button>
            <button v-if="opened.includes(d.id)" @click="disconnect(d.id)">
              <Power />Disconnect
            </button>
            <button @click="remove(d.id)"><Trash2 />Remove</button>
          </div>
        </div>
      </div>
    </section>
    <section v-else-if="page === 'settings'" class="settings sheet">
      <header>
        <Button variant="ghost" aria-label="取消" @click="page = returnPage"
          ><X
        /></Button>
        <h1>
          {{ draft.id ? 'Edit' : 'Add' }}
          {{ draft.protocol === 'ssh' ? 'SSH' : 'PC' }}
        </h1>
        <Button variant="ghost" :disabled="!draft.host.trim()" @click="save"
          >SAVE</Button
        >
      </header>
      <div class="formBody">
        <div class="scale" v-if="!draft.id">
          <button
            :class="{ checked: draft.protocol === 'rdp' }"
            @click="setProtocol('rdp')"
          >
            Windows</button
          ><button
            :class="{ checked: draft.protocol === 'ssh' }"
            @click="setProtocol('ssh')"
          >
            Linux SSH
          </button>
        </div>
        <label v-if="draft.protocol === 'ssh' && localTarget"
          >SSH TARGET<Input :model-value="localTarget" readonly
        /></label>
        <label v-else
          >{{ draft.protocol === 'ssh' ? 'HOST (DEMO)' : 'PC NAME'
          }}<Input v-model="draft.host" placeholder="PC name or IP address"
        /></label>
        <label>FRIENDLY NAME<Input v-model="draft.name" /></label>
        <template v-if="draft.protocol === 'rdp'"
          ><h2>Input</h2>
          <button class="settingLine" @click="draft.mode = 'touch'">
            <Pointer />Direct touch<Check v-if="draft.mode === 'touch'" />
          </button>
          <button class="settingLine" @click="draft.mode = 'mouse'">
            <Mouse />Mouse pointer<Check v-if="draft.mode === 'mouse'" />
          </button>
          <label class="settingLine"
            >Show touch indicator<Switch
              v-model="draft.showTouches"
              aria-label="Show touch indicator"
          /></label>
          <label class="settingLine"
            >Swap mouse buttons<Switch
              v-model="draft.swap"
              aria-label="Swap mouse buttons"
          /></label>
          <h2>Device &amp; Audio Redirection</h2>
          <label class="settingLine"
            >Connect audio<Switch
              aria-label="Connect audio"
              v-model="draft.audio"
          /></label>
          <button v-if="draft.audio" class="soundTest" @click="testSound">
            <Volume2 :size="16" /> Test sound
          </button>
          <small v-if="soundError">{{ soundError }}</small></template
        >
        <template v-else>
          <h2>Terminal</h2>
          <label class="settingLine fontSetting">
            Font size
            <select v-model.number="draft.fontSize" aria-label="Font size">
              <option v-for="n in 19" :key="n" :value="n + 7">
                {{ n + 7 }} px
              </option>
            </select>
          </label>
        </template>
        <label class="settingLine"
          >Clipboard<Switch v-model="draft.clipboard" aria-label="Clipboard"
        /></label>
        <template v-if="draft.protocol === 'rdp'"
          ><h2>Display</h2>
          <label class="settingLine"
            >Dynamic resolution<Switch
              aria-label="Dynamic resolution"
              v-model="draft.dynamic"
          /></label>
          <button class="displayChoice" @click="display">
            Customize display resolution<span
              >{{ draft.dynamic ? 'Follow window' : format(draft.resolution) }},
              {{ draft.scale }}% scaling</span
            >
          </button>
        </template>
        <p v-else class="sshInfo">
          {{
            localTarget
              ? 'Using the local SSH gateway.'
              : 'Local demo shell · No remote connection'
          }}
        </p>
      </div>
    </section>
    <section v-else-if="page === 'resolution'" class="settings sheet">
      <header>
        <Button variant="ghost" @click="page = 'settings'" aria-label="返回"
          ><ChevronLeft
        /></Button>
        <h1>Display</h1>
        <Button
          variant="ghost"
          :disabled="!draft.dynamic && custom && !valid"
          @click="applySize"
          >DONE</Button
        >
      </header>
      <div class="formBody">
        <h2>Scaling</h2>
        <div class="scale">
          <button
            v-for="n in [100, 125, 150, 175, 200]"
            :key="n"
            :class="{ checked: draft.scale === n }"
            @click="draft.scale = n"
          >
            {{ n }}%
          </button>
        </div>
        <h2>Resolution</h2>
        <label class="settingLine"
          >Dynamic resolution<Switch
            aria-label="Dynamic resolution"
            v-model="draft.dynamic"
        /></label>
        <template v-if="!draft.dynamic">
          <button
            class="settingLine"
            v-for="s in sizes"
            :key="s"
            @click="chooseResolution(s)"
          >
            {{ format(s) }}<Check v-if="draft.resolution === s && !custom" />
          </button>
          <button class="settingLine" @click="custom = true">
            Custom<Check v-if="custom" />
          </button>
          <div class="dimensions" v-if="custom">
            <Input aria-label="Width" type="number" v-model="customW" /> ×
            <Input aria-label="Height" type="number" v-model="customH" />
          </div>
          <small v-if="custom && !valid"
            >Enter whole numbers from 320 to 8192.</small
          ></template
        >
      </div>
    </section>
    <section v-else-if="page === 'error'" class="error sheet">
      <div>
        <h1>Unable to connect</h1>
        <p>
          We couldn't connect to the remote PC. Make sure the PC is turned on
          and connected to the network and that remote access is enabled.
        </p>
        <p>
          Error code: 0x204<br />Activity ID:<br />
          {{ activityId }}
        </p>
        <Button variant="ghost" @click="home">CLOSE</Button>
      </div>
    </section>
    <ConnectionScreen
      v-if="page === 'connecting'"
      :attempt="attempt"
      :activity-id="activityId"
      @cancel="cancelConnection"
    />
  </main>
</template>
