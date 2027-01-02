module.exports = {
  root: true,
  extends: '@react-native',
  overrides: [
    {
      files: ['jest.setup.js'],
      env: {jest: true},
    },
    // The todo core is copied into Toolbox as it is, so it may depend on nothing of this app's.
    {
      files: ['src/tools/todo/core/**'],
      excludedFiles: ['src/tools/todo/core/testing/**'],
      rules: {
        'no-restricted-imports': [
          'error',
          {
            patterns: [
              {
                // Everything, then give back uuid and sibling files; '..' stops paths climbing out.
                group: ['*', '!uuid', '!.', '..', '!./*'],
                message: 'The todo core imports only its own files and uuid.',
              },
            ],
          },
        ],
      },
    },
  ],
};
