export const modules = {
  knowledge: ['find recipe', 'Find sourced production recipes and generate editable tool inputs.'],
  npc: ['run play replay compare', 'Simulate behavior trees, navigation, group tactics and story triggers.'],
  liveops: [
    'ingest report preview apply rollback active history',
    'Analyze private events or stage a versioned economy calendar.',
  ],
  backend: ['serve', 'Start account, save, score, guild and trade services on loopback.'],
  collab: [
    'manifest snapshot send check apply undo build',
    'Exchange reviewed assets and build dependency-aware releases.',
  ],
};
export const workshopCommands = Object.fromEntries(
  Object.entries(modules).map(([key, [actions, description]]) => [
    key,
    [
      '<action>',
      description,
      key === 'npc'
        ? 'input= dir= out= packet= trusted-package informed json'
        : key === 'backend'
          ? 'input= dir= json'
          : key === 'collab'
            ? 'input= dir= out= packet= json'
            : 'input= dir= out= json',
      actions +
        '. ' +
        {
          backend:
            'Pass --dir PRIVATE_DIR. Read the foreground URL from stdout. Optional --input sets port and starter inventory.',
          knowledge:
            'Use --dir PROJECT to inspect a game instead of templates. Filter --input by type, stage, constraint, fault or text. For recipe pass a JSON object containing id.',
          collab:
            'Use manifest --dir PROJECT to inventory a game, then --dir PROJECT --input MANIFEST. Supply --packet SNAPSHOT for send or --packet CHANGE for check, apply and undo.',
          liveops:
            'Use --dir PRIVATE_DIR with --input FILE. Apply or roll back the saved preview. Use --out for a new receipt.',
          npc: 'Use run for grids, play --dir PROJECT --trusted-package for game controllers. Review the declared advisor before --informed. Use replay with a recording or compare --input NEW --packet BASE for matching environment tasks.',
        }[key],
    ],
  ]),
);
