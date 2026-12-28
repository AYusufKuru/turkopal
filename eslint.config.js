const { defineConfig, globalIgnores } = require('eslint/config');
const expoConfig = require('eslint-config-expo/flat');

module.exports = defineConfig([
  globalIgnores(['dist/*', 'android/*', 'ios/*', '.expo/*', 'supabase/functions/*']),
  expoConfig,
  {
    rules: {
      // Adların varlığını TypeScript denetler, bu kural Expo paketlerinin tiplerini okuyamıyor.
      'import/namespace': 'off',
      // Ekran açılınca sunucudan veri çeken etkiler bu kurala takılıyor.
      'react-hooks/set-state-in-effect': 'off',
    },
  },
]);
