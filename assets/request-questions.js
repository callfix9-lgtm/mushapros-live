'use strict';
window.MushaQuestions = (() => {
  const property = ['property_type','What type of property is this?', ['House','Flat or townhouse','Business premises','Other property','Not sure']];
  const materials = ['materials','Who should supply the materials?', ['I want the professional to supply them','I already have the materials','Let’s decide together']];
  const bathroom = [
    property,
    ['bathroom_type','Which bathroom are you working on?', ['Shared bathroom','En-suite bathroom','Guest toilet','More than one bathroom','Not sure']],
    ['bathroom_plans','How far along is the design?', ['I have plans','I have a rough idea','I need help with the design']],
    ['plumbing_changes','Will any fittings need to move?', ['Yes','No','I’d like the professional to advise']],
    ['fittings','Which fittings need to move?', ['Basin','Toilet','Bath or shower','Several fittings','Not sure']],
    materials
  ];
  const plumbing = [
    ['plumbing_work','What kind of plumbing work is it?', ['Fix a problem','Replace an existing fitting','Install something new','I need advice']],
    property,
    ['plumbing_fixture','What needs attention?', ['Pipes or drainage','Tap or basin','Toilet','Bath or shower','Geyser or water supply','Several items','Something else']],
    materials
  ];
  function questions(service,answers={}){
    if(service==='bathroom-renovation'){
      return bathroom.filter(([key])=>key!=='fittings'||answers.plumbing_changes==='Yes');
    }
    if(['group-plumbing-and-drainage','bathroom-plumbing','kitchen-plumbing'].includes(service)){
      return plumbing.filter(([key])=>key!=='materials'||['Replace an existing fitting','Install something new'].includes(answers.plumbing_work));
    }
    return [];
  }
  function entries(service,answers={}){
    return questions(service,answers)
      .filter(([key,,choices])=>choices.includes(answers[key]))
      .map(([key,label])=>[label,answers[key]]);
  }
  return {questions,entries};
})();
