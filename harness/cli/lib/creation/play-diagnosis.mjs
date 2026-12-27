// Shared, reviewed regression cases. No project content enters the rule library.
export function diagnoseScript(name,available) {
  const parts=name.split('/');
  if(parts.some(p=>!p||p.startsWith('.')||p==='node_modules'||/[\\:\0]/.test(p)))return;
  const leaf=parts.pop();
  const candidates=new Set();
  for(let i=0;i<Math.min(parts.length,8);i++){
    const file=[...parts.filter((_,j)=>i!==j),leaf].join('/');
    if(available(file))candidates.add(file);
  }
  if(candidates.size!==1)return;
  return {signature:'script-extra-directory',requested:name,found:[...candidates][0],
    cause:'The requested script is unavailable. A local file with the same name exists one level up in the path.',
    fix:'Check the importer or import map against the found path. Keep companion modules together and replay the original inputs.'};
}

// Resolve only ordinary local URLs. Import maps and <base> need the browser.
async function scriptURLs(html,moduleFile){
  const [{parse},{parse:imports}]=await Promise.all([import('parse5'),import('es-module-lexer/js')]);
  const queue=[parse(html)],urls=[];
  for(const node of queue) {
    if(node.childNodes)queue.push(...node.childNodes);
    if(node.tagName==='base')return [];
    if(node.tagName!=='script')continue;
    const attrs=Object.fromEntries(node.attrs.map(a=>[a.name,a.value]));
    const type=attrs.type?.trim().toLowerCase();
    if(type==='importmap')return [];
    if(attrs.src!==undefined&&!moduleFile){urls.push(attrs.src);continue;}
    if(type==='module'){
      const code=attrs.src!==undefined?moduleFile(attrs.src):node.childNodes[0]?.value;
      if(!code)continue;
      try {
        for(const item of imports(code)[0]){
          if(moduleFile&&(item.type!=='static'||item.typeOnly))continue;
          if(item.type!=='import-meta'&&item.specifier?.startsWith('./'))urls.push(item.specifier);
        }
      } catch { /* Syntax diagnostics belong to the browser. */ }
    }
  }
  return urls;
}

// Direct imports in the main document or a sibling module only. No text search,
// speculative dynamic imports, external URLs, or resolution through aliases.
export function declaredGameImports(html,moduleFile){
  return scriptURLs(html,moduleFile);
}
export async function scriptHints(html,available) {
  const urls=await scriptURLs(html);
  const hints=[];
  for(const specifier of new Set(urls.slice(0,64))){
    if(!/^(?:\.\/)?[a-zA-Z0-9_/-][a-zA-Z0-9_./-]{0,180}\.m?js$/.test(specifier))continue;
    const name=specifier.replace(/^\.\//,'');
    if(available(name))continue;
    const hint=diagnoseScript(name,available);
    if(hint)hints.push(hint);
    if(hints.length===4)break;
  }
  return hints;
}

// Inspect only a failing inline source line, without instrumenting the game's DOM.
export function failedLookup(html,at) {
  const source=html.split(/\r?\n/,at)[at-1];
  if(!source||source.length>1500)return;
  const reads=[...source.matchAll(/(?:document\.getElementById|\$)\s*\(\s*(['"])([a-zA-Z_][\w-]{0,89})\1\s*\)\s*\./g)];
  if(reads.length!==1)return;
  const [match,,id]=reads[0];
  if(match.startsWith('$')&&!/\b(?:const|let|var)\s+\$\s*=\s*\(?\s*(\w+)\s*\)?\s*=>\s*document\.getElementById\(\s*\1\s*\)/.test(html))return;
  return id;
}

export async function lookupHints(page,body,lines) {
  if(!lines.size)return [];
  const html=body.toString('utf8');
  const candidates=[...lines].map(line=>({line,id:failedLookup(html,line)})).filter(x=>x.id);
  if(!candidates.length)return [];
  const matches=await page.evaluate(rows=>rows.filter(({id})=>
    !document.getElementById(id)&&document.getElementsByClassName(id).length===1),candidates);
  return matches.map(({id,line})=>({
    signature:'class-without-id',line,id,
    cause:'A failing ID lookup has no matching ID. One element has the same class at inspection time.',
    fix:'Check the intended element and when it exists. Align its ID or selector and repeat the same inputs.'
  }));
}

// Source hint only. Three writes the converted output color to this uniform.
// A clean run alone cannot prove that the scene looked right.
export function fogAliasHint(body){
  if(!body.includes('fogColor'))return;
  const code=body.toString();
  const binding=/^[ \t]*([\w$]+)\.uniforms\.fogColor\s*=\s*\{\s*value\s*:\s*[\w$]+\.fog\.color\s*\}/m.exec(code);
  if(!binding)return;
  const enabled=code.matchAll(/^[ \t]*([\w$]+)\.fog\s*=\s*true\s*;/gm);
  if(!Array.from(enabled).some(match=>match[1]===binding[1]))return;
  return {signature:'three-shared-fog-color',
    cause:'A fog-enabled material appears to share the scene fog color. Three writes converted colors back into this uniform, which can bleach distant objects.',
    fix:'Give fogColor its own scene.fog.color.clone(). Check scene.fog.color.getHexString() before and after ten frames with unchanged fog.'};
}
