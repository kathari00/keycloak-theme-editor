import assert from 'node:assert/strict'
import { test } from 'node:test'
import { renderCatalog } from '../generate-preset-catalog.mjs'

test('JSON, CSS and gallery are generated from the same approved value', () => {
  const files = renderCatalog([{ id: 'demo', label: 'Demo', primaryColor: '#fefefe' }])
  assert.deepEqual(JSON.parse(files.get('demo.json')), { version: 1, primaryColor: '#FEFEFE' })
  assert.match(files.get('demo.css'), /--quickstart-primary-color: #FEFEFE;/)
  assert.match(files.get('demo.css'), /--quickstart-primary-invert-l: 0%;/)
  assert.match(files.get('index.html'), /href="demo.json" download/)
  assert.match(files.get('index.html'), /href="demo.css" download/)
  assert.deepEqual(JSON.parse(files.get('index.json')).presets[0].json, 'demo.json')
})

test('apply white contrast on dark colors and reject non-token values', () => {
  const entry = { id: 'demo', label: 'Demo', primaryColor: '#111111' }
  assert.match(renderCatalog([entry]).get('demo.css'), /--quickstart-primary-invert-l: 100%;/)
  assert.throws(() => renderCatalog([entry, entry]))
  assert.throws(() => renderCatalog([{ ...entry, id: '../other' }]))
  assert.throws(() => renderCatalog([{ ...entry, label: '<em>Demo</em>' }]))
  assert.throws(() => renderCatalog([{ ...entry, primaryColor: 'blue' }]))
})
