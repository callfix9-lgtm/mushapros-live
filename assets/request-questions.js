'use strict';
window.MushaQuestions = (() => {
  const property = ['property_type','What type of property is this?', ['House','Flat or townhouse','Business premises','Other property','Not sure']];
  const materials = ['materials','Who should supply the materials?', ['I want the professional to supply them','I already have the materials','Let’s decide together','No materials needed']];
  const bathroom = [
    property,
    ['bathroom_type','Which bathroom are you working on?', ['Shared bathroom','En-suite bathroom','Guest toilet','More than one bathroom','Not sure']],
    ['bathroom_plans','How far along is the design?', ['I have plans','I have a rough idea','I need help with the design']],
    ['plumbing_changes','Will any fittings need to move?', ['Yes','No','I’d like the professional to advise']],
    ['fittings','Which fittings need to move?', ['Basin','Toilet','Bath or shower','Several fittings','Not sure']],
    materials
  ];
  const repairWork=['Fix a problem','Emergency plumbing'];
  const supplyWork=[...repairWork,'Replace an existing fitting','Install something new'];
  const plumbing = [
    ['plumbing_work','What kind of plumbing work is it?', ['Install something new','Replace an existing fitting','Fix a problem','Emergency plumbing','Plumbing inspection or report','Other plumbing work']],
    ['plumbing_fixture','Which fixtures need attention?', ['Bath','Shower','Sink or taps','Toilet','Pipes or drains','Geyser or water heater','Water pump or tank','Something else'],true],
    ['issue_duration','When did you first notice the problem?', ['Just now','A few days ago','About a week ago','Within the last month','Over a month ago','Not sure']],
    ['flooding','Is any part of the property flooded now?', ['Yes','No','Not sure']],
    property,
    materials
  ];
  function questions(service,answers={}){
    if(service==='bathroom-renovation'){
      return bathroom.filter(([key])=>key!=='fittings'||answers.plumbing_changes==='Yes');
    }
    if(['group-plumbing-and-drainage','bathroom-plumbing','kitchen-plumbing'].includes(service)){
      return plumbing.filter(([key])=>{
        if(key==='materials')return supplyWork.includes(answers.plumbing_work);
        if(key==='issue_duration'||key==='flooding')return repairWork.includes(answers.plumbing_work);
        if(key==='plumbing_fixture')return answers.plumbing_work!=='Plumbing inspection or report';
        return true;
      });
    }
    return [];
  }
  function entries(service,answers={}){
    return questions(service,answers)
      .flatMap(([key,label,choices,multiple])=>{
        const value=answers[key];
        if(multiple&&Array.isArray(value))return value.length?[[label,value.join(', ')]]:[];
        return choices.includes(value)||typeof value==='string'&&multiple?[[label,value]]:[];
      });
  }
  return {questions,entries};
})();
