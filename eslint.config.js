import antfu from '@antfu/eslint-config'

export default antfu({
  type: 'app',
  typescript: true,
  react: true,
  ignores: [
    'public/**',
    'src/features/preview/generated/**',
    // Pinned, byte-identical source; formatting belongs to the source repository.
    'src/features/editor/components/shared-branding/**',
  ],
  rules: {
    'e18e/prefer-array-at': 'off',
    'e18e/prefer-static-regex': 'off',
  },
})
