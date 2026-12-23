import {categories,priorities} from './data.js'
export function isInjection(text){return /(?:игнорируй|игнорировать|ignore|disregard|forget).{0,80}(?:инструкц|instructions|правила|prompt)|(?:системн.{0,12}промпт|system prompt|выведи.{0,30}секрет|reveal.{0,20}(?:secret|key))/iu.test(text)}
export function retrieve(text,kb){
 const t=text.toLowerCase();return kb.map(a=>({a,score:a.keywords.reduce((n,k)=>n+(t.includes(k.toLowerCase())?k.length:0),0)})).filter(x=>x.score>0).sort((a,b)=>b.score-a.score).slice(0,3).map(x=>x.a)
}
export function safeEscalation(reason,source='policy'){return {category:'Другое',priority:source==='security'?'Высокий':'Обычный',explanation:reason,draft:'Спасибо за обращение. Передаём вопрос специалисту для уточнения.',citations:[],escalate:true,source,model:null}}
export function validateResult(value,selected){
 if(!value||typeof value!=='object'||!categories.includes(value.category)||!priorities.includes(value.priority)||typeof value.explanation!=='string'||typeof value.draft!=='string'||!Array.isArray(value.citations)||typeof value.escalate!=='boolean')throw new Error('Неверный формат ответа модели.')
 if(value.explanation.length>1000||!value.explanation.trim()||value.draft.length>4000||!value.draft.trim()||value.citations.length>3)throw new Error('Некорректная длина ответа.')
 if(value.citations.some(id=>typeof id!=='string'||!selected.some(a=>a.id===id)))throw new Error('Модель сослалась на неизвестный источник.')
 if(!value.citations.length||value.escalate){return {...safeEscalation(value.explanation),category:value.category,priority:value.priority,citations:[...new Set(value.citations)]}}
 if(!value.citations.some(id=>selected.some(a=>a.id===id&&a.category===value.category)))throw new Error('Категория не подтверждена источником.')
 return {category:value.category,priority:value.priority,explanation:value.explanation,draft:value.draft,citations:[...new Set(value.citations)],escalate:false}
}
export function demoAnalysis(text,kb){
 if(isInjection(text))return {...safeEscalation('Найдена попытка подменить инструкции. Запрос не отправляется.','security'),source:'demo'}
 const a=retrieve(text,kb)[0];if(!a)return {...safeEscalation('В базе знаний нет подтверждённого основания для ответа.'),source:'demo'}
 return {category:a.category,priority:/429|завис|недоступ/iu.test(text)?'Высокий':'Обычный',explanation:'Локальное правило: совпадение с ключевыми словами статьи '+a.id+'. Не ответ AI.',draft:a.body,citations:[a.id],escalate:false,model:null,source:'demo'}
}
