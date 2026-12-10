export interface PatchControlsOptions {
  /** The display's patch name; becomes inline-editable for user patches. */
  nameElement: HTMLElement
  onPrevious(): void
  onNext(): void
  onSave(): void
  /** Called with a trimmed, non-empty name when an edit is committed. */
  onRename(name: string): void
}
export interface PatchView {
  name: string
  isEdited: boolean
  isRenamable: boolean
}
export interface PatchControls {
  element: HTMLElement
  draw(view: PatchView): void
}

// === PUBLIC API ===

/** Previous / Next / Save pushes, an "edited" mark, and inline rename on the display's name. */
export function createPatchControls({ nameElement, onPrevious, onNext, onSave, onRename }: PatchControlsOptions): PatchControls {
  const element = document.createElement('div')
  element.className = 'patch-controls label'
  element.innerHTML = `
    <button class="push" aria-label="Previous patch"></button><span>Prev</span>
    <button class="push" aria-label="Next patch"></button><span>Next</span>
    <button class="push" aria-label="Save patch"></button><span>Save</span>
    <span class="patch-controls__edited" hidden>Edited</span>`
  const [previousButton, nextButton, saveButton] = element.querySelectorAll('button')
  const editedMark = element.querySelector<HTMLElement>('.patch-controls__edited')!
  previousButton.addEventListener('click', onPrevious)
  nextButton.addEventListener('click', onNext)
  saveButton.addEventListener('click', onSave)

  let committedName = ''
  nameElement.addEventListener('keydown', event => {
    if (event.key === 'Enter') {
      event.preventDefault()
      nameElement.blur()
    }
    if (event.key === 'Escape') {
      nameElement.textContent = committedName
      nameElement.blur()
    }
  })
  nameElement.addEventListener('blur', () => {
    const editedName = (nameElement.textContent ?? '').trim()
    if (!editedName || editedName === committedName) {
      nameElement.textContent = committedName
      return
    }
    onRename(editedName)
  })

  function draw({ name, isEdited, isRenamable }: PatchView) {
    committedName = name
    if (document.activeElement !== nameElement) nameElement.textContent = name
    editedMark.hidden = !isEdited
    if (isRenamable) {
      nameElement.contentEditable = 'plaintext-only'
      nameElement.title = 'Click to rename'
    } else {
      nameElement.removeAttribute('contenteditable')
      nameElement.removeAttribute('title')
    }
  }

  return { element, draw }
}
