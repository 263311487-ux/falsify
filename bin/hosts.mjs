// Shared with the offline guide. Paths are relative to the selected scope.
const profile = (id,label,project,user,kind,config,evidence='docs') =>
  ({id,label,project,user,kind,config,evidence});
export const hosts = [
  profile('codex','OpenAI Codex','.agents/skills/falsify','.codex/skills/falsify','toml','CODEX_HOME/config.toml','probe'),
  profile('claude','Claude Code','.claude/skills/falsify','.claude/skills/falsify','stdio','.mcp.json'),
  profile('copilot','GitHub Copilot','.github/skills/falsify','.copilot/skills/falsify','stdio','.mcp.json'),
  profile('vscode','VS Code · Local (legacy)','.github/skills/falsify','.copilot/skills/falsify','vscode','.vscode/mcp.json','legacy'),
  profile('gemini','Gemini CLI','.gemini/skills/falsify','.gemini/skills/falsify','stdio','.gemini/settings.json'),
  profile('hermes','Hermes Agent','.hermes/skills/falsify','.hermes/skills/falsify',null,null,'probe'),
  profile('cursor','Cursor','.cursor/skills/falsify','.cursor/skills/falsify','stdio','.cursor/mcp.json','legacy'),
  profile('opencode','OpenCode V2','.opencode/skills/falsify','.config/opencode/skills/falsify','opencode','opencode.jsonc'),
  profile('opencode-v1','OpenCode V1','.opencode/skills/falsify','.config/opencode/skills/falsify','opencode-v1','opencode.json','legacy'),
  profile('devin','Devin Local','.devin/skills/falsify','.config/devin/skills/falsify','stdio','.devin/mcp_config.json'),
  profile('windsurf','Windsurf','.windsurf/skills/falsify',null,null,null,'legacy'),
  profile('desktop','Claude Desktop',null,null,'stdio','claude_desktop_config.json','portable'),
  profile('agents','Agent Skills','.agents/skills/falsify','.agents/skills/falsify',null,null,'portable'),
  profile('chat','Chat only',null,null,null,null,'portable'),
];

export const prompts = {
  zh:'请按 falsify 协议审查我接下来的判断。简单问题直接回答。遇到重要或不确定的问题，区分观测、假设和转述，提出能解释同一证据的竞争机制。先写下不同预测和推翻条件，再选能分清它们的检验。只用实际可用且获授权的工具，未执行就标明待检验。检查能否识别已知错误、放过正确对照，撤回失效来源支持的结论。若所有预测都错，保留失败，尝试改换描述方式，再用未参与修正的新证据复测。简要给出结论、依据、局限和什么会改变结论。用我的语言回答。',
  en:'Use falsify on my next claim. Answer simple questions directly. For important or uncertain decisions, separate observations, assumptions and reports. Find a rival mechanism consistent with the record. State divergent predictions and rejection conditions before choosing a discriminating test. Use only available, authorized tools. Mark unrun checks as pending. Check that the test catches a known error and preserves a valid control. Withdraw conclusions that depend on invalid sources. If all forecasts fail, preserve the failure, try another representation and retest with evidence held out from the revision. Give a concise verdict, evidence, limits and what would change it. Use my language.',
};

export function snippet(kind,node,server) {
  const json = value => JSON.stringify(value,null,2);
  const local = {type:'local',command:[node,server]};
  const entry = {type:'stdio',command:node,args:[server]};
  switch (kind) {
    case 'toml':
      return '[mcp_servers.falsify]\ncommand = ' + JSON.stringify(node) + '\nargs = ' + JSON.stringify([server]);
    case 'stdio': return json({mcpServers:{falsify:entry}});
    case 'vscode': return json({servers:{falsify:entry}});
    case 'opencode': return json({mcp:{servers:{falsify:{...local,protocol:'legacy'}}}});
    case 'opencode-v1': return json({mcp:{falsify:local}});
    default: throw Error('No stdio profile for this host');
  }
}
