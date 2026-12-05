function a(e,l){let t=e.soloDailyPlays??1;if(t===0)return null;let o=e.selectedCategoryId==null?0:l.get(e.selectedCategoryId)??0;return Math.max(0,t-o)}export{a};
