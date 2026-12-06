-- Keep existing requests and support the new guided plumbing answers.
create or replace function private.valid_service_answers(service text, answers jsonb) returns boolean
language sql immutable security invoker set search_path='' as $$
  select case
    when jsonb_typeof(answers) <> 'object' then false
    when answers = '{}'::jsonb then true
    when service is null or service not in ('bathroom-renovation','group-plumbing-and-drainage','bathroom-plumbing','kitchen-plumbing') then false
    else not exists (
      select from jsonb_each_text(answers) answer
      where not coalesce(case answer.key
        when 'property_type' then answer.value in ('House','Flat or townhouse','Business premises','Other property','Not sure')
        when 'materials' then (service='bathroom-renovation' or answers->>'plumbing_work' in ('Replace an existing fitting','Install something new','Fix a problem','Emergency plumbing'))
          and answer.value in ('I want the professional to supply them','I already have the materials','Let’s decide together','No materials needed')
        when 'bathroom_type' then service='bathroom-renovation'
          and answer.value in ('Shared bathroom','En-suite bathroom','Guest toilet','More than one bathroom','Not sure')
        when 'bathroom_plans' then service='bathroom-renovation'
          and answer.value in ('I have plans','I have a rough idea','I need help with the design')
        when 'plumbing_changes' then service='bathroom-renovation'
          and answer.value in ('Yes','No','I’d like the professional to advise')
        when 'fittings' then service='bathroom-renovation' and answers->>'plumbing_changes'='Yes'
          and answer.value in ('Basin','Toilet','Bath or shower','Several fittings','Not sure')
        when 'plumbing_work' then service<>'bathroom-renovation'
          and answer.value in ('Fix a problem','Replace an existing fitting','Install something new','I need advice','Emergency plumbing','Plumbing inspection or report','Other plumbing work')
        when 'issue_duration' then service<>'bathroom-renovation' and answers->>'plumbing_work' in ('Fix a problem','Emergency plumbing')
          and answer.value in ('Just now','A few days ago','About a week ago','Within the last month','Over a month ago','Not sure')
        when 'flooding' then service<>'bathroom-renovation' and answers->>'plumbing_work' in ('Fix a problem','Emergency plumbing')
          and answer.value in ('Yes','No','Not sure')
        when 'plumbing_fixture' then service<>'bathroom-renovation' and (
          case jsonb_typeof(answers->'plumbing_fixture')
            when 'string' then answer.value in ('Pipes or drainage','Tap or basin','Toilet','Bath or shower','Geyser or water supply','Several items','Something else')
            when 'array' then jsonb_array_length(answers->'plumbing_fixture') between 1 and 8
              and answers->>'plumbing_work' is distinct from 'Plumbing inspection or report'
              and not exists(select from jsonb_array_elements(answers->'plumbing_fixture') item
                where item not in ('"Bath"'::jsonb,'"Shower"'::jsonb,'"Sink or taps"'::jsonb,'"Toilet"'::jsonb,'"Pipes or drains"'::jsonb,'"Geyser or water heater"'::jsonb,'"Water pump or tank"'::jsonb,'"Something else"'::jsonb))
            else false
          end
        )
        else false
      end,false)
    )
  end
$$;
