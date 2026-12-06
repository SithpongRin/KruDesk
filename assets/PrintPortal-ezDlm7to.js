import{c as d,X as s,bN as c,j as u}from"./index-B3GOQmuc.js";import{r as p}from"./vendor-react-B72DRlFv.js";/**
 * @license lucide-react v1.75.0 - ISC
 *
 * This source code is licensed under the ISC license.
 * See the LICENSE file in the root directory of this source tree.
 */const n={name:"printer",size:24,node:[["path",{d:"M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2",key:"143wyd"}],["path",{d:"M6 9V3a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v6",key:"1itne7"}],["rect",{x:"6",y:"14",width:"12",height:"8",rx:"1",key:"1ue0tg"}]]};n.node;const h=d(n),a="krudesk-printing";async function l(t,i,e){if(typeof document>"u"||typeof window>"u")return;await s(),document.body.classList.add(a);const r=()=>{document.body.classList.remove(a),window.removeEventListener("afterprint",r),e==null||e()};window.addEventListener("afterprint",r,{once:!0});try{c(t,i)}catch(o){throw r(),o}}var m=p();const w=({children:t})=>typeof document>"u"?null:m.createPortal(u.jsx("div",{className:"krudesk-print-root","aria-hidden":"true","data-testid":"print-portal",children:t}),document.body);export{h as P,w as a,l as p};
