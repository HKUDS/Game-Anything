import {studio,id,int,str,obj,list,check,unique,digest,json,template} from '../../cli/lib/project/production/common.mjs';

const sheet=obj({name:id,columns:list(str,1,100),rows:list(list(str,1,100),1,10000)});
const fields={active:int(1,100),history:list(obj({source:str,sheets:list(sheet,1,100)}),1,100)};
const key=/^[A-Za-z][A-Za-z0-9_]{0,62}$/;
function parse({source,sheets},revision){
  unique(sheets.map(s=>s.name.toLowerCase()),'sheet');
  const references=[];
  const tables=sheets.map(({name,columns,rows})=>{
    check(columns[0]==='id:key','First column must be id:key in '+name);
    const schema=columns.map(c=>{
      const [field,type,...extra]=c.split(':');
      check(!extra.length&&key.test(field)&&/^(key|int|long|number|text|bool|ref@[A-Za-z][A-Za-z0-9_-]*)$/.test(type??''),'Invalid column '+c);
      return {field,type};
    });
    unique(schema.map(c=>c.field),'column');
    unique(rows.map(r=>r[0]),'key in '+name);
    const data=rows.map((row,i)=>{
      check(row.length===columns.length,'Wrong width at '+name+' row '+(i+2));
      return Object.fromEntries(schema.map(({field,type},j)=>{
        const value=row[j],cell=name+'!R'+(i+2)+'C'+(j+1);
        switch(type){
          case 'key':check(key.test(value),'Invalid key '+cell);break;
          case 'int':
          case 'long':
            check(/^-?(0|[1-9]\d*)$/.test(value)&&Number.isSafeInteger(+value),'Invalid integer '+cell);
            check(type==='long'||(+value>=-2147483648&&+value<=2147483647),'Int32 overflow at '+cell+'. Use long for larger integers');
            return [field,+value];
          case 'number':
            check(/^-?(0|[1-9]\d*)(\.\d+)?([eE][+-]?\d+)?$/.test(value)&&Number.isFinite(+value),'Invalid number '+cell);
            return [field,+value];
          case 'bool':
            check(['true','false'].includes(value),'Invalid boolean '+cell);
            return [field,value==='true'];
          case 'text':break;
          default:references.push({sheet:type.slice(4),key:value,cell});
        }
        return [field,value];
      }));
    });
    return {name,columns,data};
  });
  const ids=new Map(tables.map(t=>[t.name,new Set(t.data.map(r=>r.id))]));
  for(const ref of references)check(ids.get(ref.sheet)?.has(ref.key),'Broken reference '+ref.cell);
  return {revision,source,tables};
}

export const tables=studio('tables','integration','build',fields,({history,active})=>{
  check(active<=history.length,'Unknown revision');
  const assets={'workbook.py':template('workbook.py'),'sync.mjs':template('sync.mjs'),
    'ConfigReader.cs':template('ConfigReader.cs'),'config_reader.gd':template('config_reader.gd'),
    'history.json':json({history,active})};
  const revisions=history.map((book,i)=>{
    const snapshot=parse(book,i+1);
    const name='config-'+(i+1)+'.json';
    assets[name]=json(snapshot);
    if(i+1===active){
      assets['config.json']=assets[name];
      for(const table of snapshot.tables)assets['rows-'+table.name+'.json']=json(table.data);
    }
    return {revision:i+1,name,source:book.source,sha256:digest(assets[name])};
  });
  assets['versions.json']=json({active,revisions});
  return {assets};
});
