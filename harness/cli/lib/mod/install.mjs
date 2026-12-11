export function installGuide({ plan, host, card, steps, base, testerSource, newTerrain, testerNote }) {
  const zh = plan.locale === 'zh-CN';
  const t = plan.target;
  const name = host.editionName[plan.locale];
  const deps = t.requiredContent.map((row) => `- ${row.name} ${row.version}+：${row.url}`.replace('：', zh ? '：' : ': '));
  const role = t.installRole === 'server-host'
    ? (zh ? '由服务器房主安装；其他玩家只需加入服务器。' : 'The server host installs it; other players only join the server.')
    : (zh ? '每位玩家在自己电脑上安装。' : 'Each player installs it on their own computer.');
  const heading = zh
    ? ['需要什么', '放到哪里', '如何启用', '进游戏后留意什么', '设置与移除']
    : ['What you need', 'Where it goes', 'How to enable it', 'What to look for', 'Settings and removal'];
  const need = [
    zh ? `- ${name}，游戏版本 ${t.gameVersion}` : `- ${name}, game version ${t.gameVersion}`,
    ...(t.loader ? [zh ? `- 加载器：${t.loader} ${t.loaderVersion}` : `- Loader: ${t.loader} ${t.loaderVersion}`] : []),
    ...deps,
    ...(base ? [zh ? `- 这是在「${base}」上改造的版本：先移除原来的「${base}」，再装这一个，两者不要同时启用。` : `- This is a remix of "${base}": remove the original "${base}" first, then install this one; never enable both.`] : []),
    `- ${role}`,
    zh ? '- 在存档或世界的副本上试用，并保留未改动的备份。' : '- Try this on a copy of your save or world and keep the original backup.',
    ...(newTerrain ? [zh ? '- 第一个玩法效果需要前往新生成的区域。' : '- The first effect needs newly generated terrain.'] : []),
    ...(base ? [zh ? '- 保留原模组所需的内容及加载器。' : '- Keep the base mod’s required content and loaders installed.'] : []),
  ];
  return [
    `# ${plan.title}`, '',
    ...(testerSource
      ? [zh ? '**仅供测试者的源码包。**' : '**Source package for testers.**', '']
      : [zh ? '请在下载列表核对这份 ZIP 的实机测试状态。' : 'Check the download listing for the host test status of this exact ZIP.', '']),
    card.objective, '',
    zh ? `- 适合：${card.role}` : `- For ${card.role}`,
    zh ? `- 约 ${card.minutes} 分钟即可看到变化。` : `- See the effect in about ${card.minutes} ${card.minutes === 1 ? 'minute' : 'minutes'}.`,
    zh ? `- 游戏内反馈：${card.feedback}` : `- In-game feedback: ${card.feedback}`, '',
    `## ${heading[0]}`, '', ...need, '',
    `## ${heading[1]}`, '', ...steps.where, '',
    `## ${heading[2]}`, '', ...steps.start, '',
    `## ${heading[3]}`, '', card.firstAction, '',
    `## ${heading[4]}`, '', ...steps.reset.map((line) => `- ${line}`), '',
    ...(testerNote ? [testerNote, ''] : []),
  ].join('\n');
}
