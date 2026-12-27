// Only verbatim spans are requirements. Search expansions never become rules.
const patterns = {
  actions: /拖[拽动入进到放]|打包|贴标签?|装箱|分拣|归类|接线|连线|点选|点击|救援|救助|调度|运输|导航|倒水|分水|调查|推理|排列|排序|交换|转向|跳跃|建造|分配|交易|排队|躲避|收集|攻击|防守|种植|投掷|驾驶|射击|合成|移动|\b(?:drag(?:ging)?|drop|pack(?:ing)?|label(?:l?ing)?|classify|plant|wire|connect|rescue|dispatch|pour|trade|sort|jump|build|allocate|swap|collect|drive|shoot|investigate|defend|navigate|queue)\b/gi,
  choices: /先[^，。、！？\n】]{1,9}?[谁哪何]|走哪条路|选哪[^，。、！？\n】]{1,6}|[^，。、！？\n】]{1,8}(?:还是|或者)[^，。、！？\n】]{1,8}|\b(?:which|who|whether) [a-z ]{1,32}/gi,
  resources: /燃料|时间|体力|金钱|金币|食物|氧气|库存|电量|预算|\b(?:fuel|time|energy|money|coins|food|oxygen|budget)\b/gi,
  costs: /(?:看得见的|可见的)?代价|成本|消耗[^，。、！？\n】]{0,6}|扣除[^，。、！？\n】]{0,6}|\b(?:costs?|spend|consume)\b/gi,
  risks: /暴风雨|暴雨|超时|拥堵|堵车|过载|失败|危险|耗尽|\b(?:storm|congestion|overload|timeout|risk|failure)\b/gi,
  goals: /不同结局|通关|获胜|(?:避免(?!纯)|达成|目标是|保护)[^，。、！？\n】]{1,16}|\b(?:avoid|reach|protect|win|survive|different endings)\b[^,.!?]{0,24}/gi
};
export function extractMechanics(text) {
  return Object.fromEntries(Object.entries(patterns).map(([key,re])=>[key,[...new Set(text.match(re) ?? [])]]));
}
