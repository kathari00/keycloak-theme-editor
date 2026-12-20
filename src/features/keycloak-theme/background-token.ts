import { parse, walk } from 'css-tree'

export const LOGIN_BACKGROUND_TOKEN = '--keycloak-bg-logo-url'

/** Native themes own their background layer; older presets still need the legacy projection. */
export function usesLoginBackgroundToken(css: string): boolean {
  let supported = false
  walk(parse(css), {
    visit: 'Declaration',
    enter(node) {
      if (node.property === 'background-image' && node.value.type === 'Value'
        && node.value.children.some(value => value.type === 'Function' && value.name === 'var'
          && value.children.first?.type === 'Identifier' && value.children.first.name === LOGIN_BACKGROUND_TOKEN)) {
        supported = true
      }
    },
  })
  return supported
}
