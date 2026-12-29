const field=id=>document.getElementById(id);
const register=location.pathname==='/signup';
const action=register?'Create account':'Sign in';
if(register){
  document.title='Create account · Metrodoom';
  field('heading').textContent=action;
  field('description').textContent='Save your presets and practice settings across devices.';
  field('username').minLength=3;
  field('username').pattern='[a-zA-Z0-9_.\\-]{3,40}';
  field('username').title='3–40 letters, numbers, dots, underscores or hyphens';
  field('password').minLength=8;
  field('password').autocomplete='new-password';
  field('password').placeholder='At least 8 characters';
  field('submit').textContent=action;
  field('prompt').textContent='Already have an account?';
  field('switch').href='/signin';field('switch').textContent='Sign in';
}
field('reveal').onclick=()=>{
  const show=field('password').type==='password';
  field('password').type=show?'text':'password';
  field('reveal').textContent=show?'Hide':'Show';
  field('reveal').setAttribute('aria-pressed',show);
};
field('auth').onsubmit=async event=>{
  event.preventDefault();
  if(field('submit').disabled)return;
  field('submit').disabled=true;
  field('submit').textContent=register?'Creating account…':'Signing in…';
  field('error').textContent='';
  try{
    const response=await fetch(register?'/api/register':'/api/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({username:field('username').value.trim(),password:field('password').value})});
    if(!response.ok){
      const result=await response.json();
      throw new Error(result.error || 'Unable to sign in.');
    }
    location.replace('/');
  }catch(error){
    field('error').textContent=error instanceof TypeError?'Could not reach Metrodoom. Check your connection and try again.':error.message;
    field('submit').disabled=false;field('submit').textContent=action;
  }
};
