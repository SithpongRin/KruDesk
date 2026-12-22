import{c as o,k as s,bV as c,aP as u,j as p}from"./index-B3Gy-aF7.js";/**
 * @license lucide-react v1.75.0 - ISC
 *
 * This source code is licensed under the ISC license.
 * See the LICENSE file in the root directory of this source tree.
 */const a={name:"printer",size:24,node:[["path",{d:"M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2",key:"143wyd"}],["path",{d:"M6 9V3a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v6",key:"1itne7"}],["rect",{x:"6",y:"14",width:"12",height:"8",rx:"1",key:"1ue0tg"}]]};a.node;const m=o(a),n="krudesk-printing";async function f(t,i,e){if(typeof document>"u"||typeof window>"u")return;await s(),document.body.classList.add(n);const r=()=>{document.body.classList.remove(n),window.removeEventListener("afterprint",r),e==null||e()};window.addEventListener("afterprint",r,{once:!0});try{c(t,i)}catch(d){throw r(),d}}const h=({children:t})=>typeof document>"u"?null:u.createPortal(p.jsx("div",{className:"krudesk-print-root","aria-hidden":"true","data-testid":"print-portal",children:t}),document.body);export{m as P,h as a,f as p};
