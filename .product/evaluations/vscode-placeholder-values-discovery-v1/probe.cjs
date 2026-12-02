const fs = require('node:fs');
const path = require('node:path');
const vscode = require('vscode');
const delay = ms => new Promise(resolve => setTimeout(resolve, ms));
exports.run = async () => {
 const directory=process.env.PD044_COORD;
 const scenarios=JSON.parse(fs.readFileSync(process.env.PD044_SCENARIOS,'utf8')).cases;
 const original=JSON.parse(fs.readFileSync(process.env.PROMPTDECK_LIBRARY,'utf8'));
 const report={evidenceType:'synthetic-actual-native-VSCode-InputBox',vscode:vscode.version,versions:process.versions,cases:[]};
 let sequence=0;
 const stage=async(index,phase,specification)=>{
  const current=sequence++;
  const ack=path.join(directory,'ack-'+current+'.json');
  fs.writeFileSync(path.join(directory,'stage.json'),JSON.stringify({sequence:current,index,phase,title:'[Extension Development Host] PD-O44-ISOLATED-'+index+'.txt',...specification}));
  for(let repeat=0;repeat<200&&!fs.existsSync(ack);repeat++) await delay(50);
  if(!fs.existsSync(ack))throw Error('No verified native acknowledgment '+current);
  return JSON.parse(fs.readFileSync(ack,'utf8'));
 };
 try {
  await vscode.extensions.getExtension('promptdeck.promptdeck-vscode').activate();
  for(const [index,scenario] of scenarios.entries()){
   fs.writeFileSync(process.env.PROMPTDECK_LIBRARY,JSON.stringify(original));
   const doc=await vscode.workspace.openTextDocument(vscode.Uri.parse('untitled:PD-O44-ISOLATED-'+index+'.txt'));
   const editor=await vscode.window.showTextDocument(doc);
   await editor.edit(builder=>builder.insert(new vscode.Position(0,0),'BEFORE\n\nAFTER'));
   editor.selection=new vscode.Selection(1,0,1,0);
   const command=vscode.commands.executeCommand('promptdeck.insertPrompt');
   await delay(150);
   const promptObservation=await stage(index,'prompt',{cue:'/o44-'+scenario.id});
   const inputs=[];
   for(const [variableIndex,name] of scenario.names.entries()){
    await delay(50);
    inputs.push(await stage(index,'input',{name,cue:scenario.values[variableIndex],cancel:Boolean(scenario.cancel)}));
    if(scenario.cancel)break;
   }
   await Promise.race([command,delay(3000).then(()=>{throw Error('Insert command did not finish');})]);
   const expected=scenario.cancel?'BEFORE\n\nAFTER':'BEFORE\n'+scenario.values.join('|')+'\nAFTER';
   const actual=doc.getText();
   report.cases.push({id:scenario.id,names:scenario.names,values:scenario.values,promptObservation,inputs,expected,actual,
    selection:[editor.selection.start.line,editor.selection.start.character,editor.selection.end.line,editor.selection.end.character],
    library:JSON.parse(fs.readFileSync(process.env.PROMPTDECK_LIBRARY,'utf8')),
    pass:actual===expected&&promptObservation.actualQuery==='/o44-'+scenario.id&&inputs.every((input,i)=>input.actualQuery===scenario.values[i])});
   await vscode.commands.executeCommand('workbench.action.closeActiveEditor');
  }
  report.completed=true;
 }catch(error){report.error=String(error.stack||error);}
 finally{fs.writeFileSync(process.env.PD044_RESULT,JSON.stringify(report,null,2));}
};
