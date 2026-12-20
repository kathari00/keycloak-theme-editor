import { parse, walk } from 'css-tree'

export interface CssEditorVariable {
  name: string
  detail: string
  isColor?: boolean
}

/** The active theme's CSS is the catalog: include declared tokens and optional var() hooks. */
export function discoverThemeCssVariables(css: string): CssEditorVariable[] {
  const tokens = new Map<string, CssEditorVariable>()
  const add = (name: string) => {
    if (!/^(?:--quickstart-|--keycloak-)[\w-]+$/.test(name) || tokens.has(name))
      return
    tokens.set(name, {
      name,
      detail: 'Theme CSS token',
      isColor: /(?:^|-)color(?:-|$)|^--quickstart-text-/.test(name) && !name.endsWith('invert-l'),
    })
  }
  walk(parse(css, { parseCustomProperty: true }), (node) => {
    if (node.type === 'Declaration')
      add(node.property)
    if (node.type === 'Function' && node.name.toLowerCase() === 'var') {
      const first = node.children.first
      if (first?.type === 'Identifier')
        add(first.name)
    }
  })
  return [...tokens.values()]
}
