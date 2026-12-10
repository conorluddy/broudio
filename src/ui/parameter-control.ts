import { parameters, patch, type Id } from '../model.js'
import { Knob } from './knob.js'

export interface ParameterControl {
  element: HTMLElement
  knob: Knob
}

/** Knob + Label + Readout for one parameter; range, default and unit come from its definition. */
export function createParameterControl(id: Id, onInput: (value: number) => void): ParameterControl {
  const definition = parameters[id]
  const knob = new Knob()
  knob.min = definition.min
  knob.max = definition.max
  knob.defaultValue = definition.initial
  knob.unit = definition.unit
  knob.label = definition.label
  knob.value = patch.values[id]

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
  return { element, knob }
}
