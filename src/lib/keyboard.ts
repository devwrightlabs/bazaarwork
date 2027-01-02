export const KEYBOARD_THRESHOLD = 150

const TEXT_INPUT_TYPES = new Set(['', 'text', 'search', 'email', 'url', 'tel', 'password', 'number'])

export function isTextEntry(target: EventTarget | null): boolean {
  if (!target || typeof target !== 'object') return false
  const el = target as Partial<HTMLInputElement & HTMLTextAreaElement> & { isContentEditable?: boolean }
  if (el.disabled || el.readOnly) return false
  const tag = el.tagName?.toUpperCase()
  if (tag === 'TEXTAREA') return true
  if (tag === 'INPUT') return TEXT_INPUT_TYPES.has((el.type ?? '').toLowerCase())
  return el.isContentEditable === true
}

export interface KeyboardViewport {
  innerHeight: number
  visualHeight?: number | null
  scale?: number | null
  baselineHeight?: number
  textFocused?: boolean
}

export function isKeyboardOpen(v: KeyboardViewport): boolean {
  if (v.visualHeight == null) return false
  const scale = v.scale && v.scale > 0 ? v.scale : 1
  // Pinch zoom also reduces visualViewport.height; normalize it before comparing.
  const height = v.visualHeight * scale
  if (v.innerHeight - height > KEYBOARD_THRESHOLD) return true
  // Some Android browsers resize the layout viewport itself when the keyboard opens.
  return Boolean(
    v.textFocused &&
    v.baselineHeight != null &&
    v.baselineHeight - Math.max(v.innerHeight, height) > KEYBOARD_THRESHOLD,
  )
}

type Listener = (event: Event) => void
interface TargetLike {
  addEventListener(type: string, listener: Listener): void
  removeEventListener(type: string, listener: Listener): void
}
interface ViewportLike extends TargetLike {
  height: number
  scale?: number
}
export interface KeyboardWindow extends TargetLike {
  innerHeight: number
  innerWidth: number
  visualViewport?: ViewportLike | null
}
export interface KeyboardDocument extends TargetLike {
  activeElement: EventTarget | null
}

/** Subscribe to on-screen keyboard changes. Returns a function that removes every listener. */
export function watchKeyboard(
  win: KeyboardWindow,
  doc: KeyboardDocument,
  onChange: (open: boolean) => void,
): () => void {
  let open = false
  let disposed = false
  const set = (next: boolean) => {
    if (!disposed && next !== open) {
      open = next
      onChange(next)
    }
  }

  const vv = win.visualViewport
  if (vv) {
    let width = win.innerWidth
    let baseline = Math.max(win.innerHeight, vv.height * (vv.scale || 1))
    const update = () => {
      const focused = isTextEntry(doc.activeElement)
      if (win.innerWidth !== width) {
        width = win.innerWidth
        baseline = Math.max(win.innerHeight, vv.height * (vv.scale || 1))
      } else {
        const current = Math.max(win.innerHeight, vv.height * (vv.scale || 1))
        if (!focused || current > baseline) baseline = current
      }
      set(isKeyboardOpen({
        innerHeight: win.innerHeight,
        visualHeight: vv.height,
        scale: vv.scale,
        baselineHeight: baseline,
        textFocused: focused,
      }))
    }
    let timer: ReturnType<typeof setTimeout> | undefined
    const focusOut = () => {
      if (timer !== undefined) clearTimeout(timer)
      timer = setTimeout(() => {
        timer = undefined
        update()
      }, 0)
    }
    vv.addEventListener('resize', update)
    win.addEventListener('resize', update)
    doc.addEventListener('focusin', update)
    doc.addEventListener('focusout', focusOut)
    update()
    return () => {
      disposed = true
      vv.removeEventListener('resize', update)
      win.removeEventListener('resize', update)
      doc.removeEventListener('focusin', update)
      doc.removeEventListener('focusout', focusOut)
      if (timer !== undefined) clearTimeout(timer)
    }
  }

  let timer: ReturnType<typeof setTimeout> | undefined
  const clear = () => {
    if (timer !== undefined) clearTimeout(timer)
    timer = undefined
  }
  const coarsePointer = () => {
    const match = (win as KeyboardWindow & { matchMedia?: (query: string) => { matches: boolean } }).matchMedia
    return typeof match === 'function' ? match.call(win, '(pointer: coarse)').matches : true
  }
  const focusIn: Listener = (event) => {
    clear()
    set(isTextEntry(event.target) && coarsePointer())
  }
  const focusOut: Listener = (event) => {
    clear()
    const next = (event as FocusEvent).relatedTarget
    if (next) {
      set(isTextEntry(next) && coarsePointer())
      return
    }
    timer = setTimeout(() => {
      timer = undefined
      set(isTextEntry(doc.activeElement) && coarsePointer())
    }, 0)
  }
  doc.addEventListener('focusin', focusIn)
  doc.addEventListener('focusout', focusOut)
  set(isTextEntry(doc.activeElement) && coarsePointer())
  return () => {
    disposed = true
    clear()
    doc.removeEventListener('focusin', focusIn)
    doc.removeEventListener('focusout', focusOut)
  }
}
