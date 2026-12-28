// Preserve stable IDs. Fail missing variables before touching the live UI.
export function catalog(tables,fallback){
  if(!Object.hasOwn(tables,fallback))throw Error('Missing fallback');
  const variables=text=>[...text.matchAll(/\{([\w]+)\}/g)].map(m=>m[1]).sort().join();
  for(const [code,table] of Object.entries(tables)){
    for(const [key,text] of Object.entries(table)){
      if(typeof text!=='string'||!text.trim())throw Error('Empty translation '+code+'/'+key);
      if(Object.hasOwn(tables[fallback],key)&&variables(text)!==variables(tables[fallback][key]))
        throw Error('Variable mismatch '+code+'/'+key);
    }
  }
  const used=new Map(),missing=new Set();
  function line(locale,key,vars={}){
    const id=locale+'/'+key;
    const local=Object.hasOwn(tables,locale)?tables[locale]:{};
    if(!Object.hasOwn(local,key))missing.add(id);
    const table=Object.hasOwn(local,key)?local:tables[fallback];
    if(!Object.hasOwn(table,key)||!table[key]?.trim())throw Error('Missing line '+id);
    const value=table[key].replace(/\{([\w]+)\}/g,(_,name)=>{
      if(!Object.hasOwn(vars,name))throw Error('Missing variable '+name);
      return String(vars[name]);
    });
    used.set(id,value);return value;
  }
  async function audit(elements){
    await document.fonts.ready;
    const errors=[];
    for(const el of elements){
      const rect=el.getBoundingClientRect();
      if(!rect.width||!rect.height)continue;
      const label=el.id||el.tagName;
      if(rect.left<-.5||rect.top<-.5||rect.right>innerWidth+.5||rect.bottom>innerHeight+.5)errors.push(label+' outside');
      if(el.scrollWidth>el.clientWidth+1||el.scrollHeight>el.clientHeight+1)errors.push(label+' overflow');
      if(!el.textContent.trim())errors.push(label+' empty');
    }
    return {errors,missing:[...missing],used:[...used.keys()]};
  }
  return {line,audit};
}

// Validate translation coverage once, before displaying a locale.
export function counts(tables){
  const rules=new Map();
  for(const [locale,forms] of Object.entries(tables)){
    const rule=new Intl.PluralRules(locale);
    for(const form of rule.resolvedOptions().pluralCategories){
      if(typeof forms[form]!=='string'||!forms[form].includes('{count}'))throw Error('Missing count form '+locale+'/'+form);
    }
    rules.set(locale,{rule,format:new Intl.NumberFormat(locale),forms:{...forms}});
  }
  return (locale,n)=>{
    if(!rules.has(locale)||!Number.isSafeInteger(n)||n<0)throw Error('Invalid localized count');
    const {rule,format,forms}=rules.get(locale);
    return forms[rule.select(n)].replaceAll('{count}',format.format(n));
  };
}
