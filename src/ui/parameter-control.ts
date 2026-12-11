import type { ParameterDefinition } from '../model.js'
import { Knob } from './knob.js'

export interface ParameterControl {
  element: HTMLElement
  knob: Knob
  /** Moves the knob and readout without firing `onInput`. */
  setValue(value: number): void
}

/** Knob + Label + Readout; range, default and unit come from the definition. */
export function createParameterControl(definition: ParameterDefinition, value: number, onInput: (value: number) => void): ParameterControl {
  const knob = new Knob()
  knob.min = definition.min
  knob.max = definition.max
  knob.defaultValue = definition.initial
  knob.formatValue = definition.format
  knob.label = definition.label
  knob.value = value

  const label = document.createElement('div')
  label.className = 'label'
  label.textContent = definition.label
  const readout = document.createElement('div')
  readout.className = 'readout'
  readout.textContent = knob.valueText

  knob.addEventListener('input', () => {
    readout.textContent = knob.valueText
    onInput(knob.value)
  })

  const element = document.createElement('div')
  element.className = 'parameter-control'
  element.append(knob, label, readout)
  function setValue(value: number) {
    knob.value = value
    readout.textContent = knob.valueText
  }
  return { element, knob, setValue }
}
