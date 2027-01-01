import type { Live } from '../sim/live'
let ctx: AudioContext | null = null, hum: OscillatorNode, level: GainNode, next = 0
/** Ticks and a low hum that follow the busiest machine. Silent until turned on. */
export function sound(live: Live, on: boolean) {
  if (!on) { if (ctx?.state === 'running') void ctx.suspend(); return }
  if (!ctx) {
    ctx = new AudioContext(); hum = ctx.createOscillator(); level = ctx.createGain()
    hum.type = 'triangle'; level.gain.value = 0; hum.connect(level).connect(ctx.destination); hum.start()
  }
  if (ctx.state === 'suspended') { void ctx.resume(); return }
  const rpm = Math.max(0, ...live.machine.trains.map(t => Math.abs(live.rpm(t.nodes[0].part.id) / t.nodes[0].ratio)))
  hum.frequency.setTargetAtTime(38 + rpm * 0.25, ctx.currentTime, 0.3)
  level.gain.setTargetAtTime(rpm > 1 ? 0.018 : 0, ctx.currentTime, 0.3)
  if (rpm < 1 || ctx.currentTime < next) return
  next = ctx.currentTime + Math.max(0.13, 60 / rpm / 4)
  const o = ctx.createOscillator(), g = ctx.createGain()
  o.type = 'square'; o.frequency.value = 900 + Math.random() * 250
  g.gain.setValueAtTime(0.014, ctx.currentTime); g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.03)
  o.connect(g).connect(ctx.destination); o.start(); o.stop(ctx.currentTime + 0.04)
}
