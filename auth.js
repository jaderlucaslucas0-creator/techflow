document.addEventListener('DOMContentLoaded',()=>{
  const accountKey='techflow-accounts';
  const getAccounts=()=>JSON.parse(localStorage.getItem(accountKey)||'[]');
  const setAccounts=accounts=>localStorage.setItem(accountKey,JSON.stringify(accounts));
  const loginScreen=document.querySelector('#loginScreen');
  const show=view=>{
    document.querySelector('#loginForm').classList.toggle('auth-hidden',view!=='login');
    document.querySelector('#registerForm').classList.toggle('auth-hidden',view!=='register');
    document.querySelector('#loginError').textContent='';
    document.querySelector('#registerError').textContent='';
  };
  const enter=(account,remember)=>{
    (remember?localStorage:sessionStorage).setItem('techflow-auth',JSON.stringify({user:account.user,name:account.name}));
    loginScreen.classList.add('hidden');
  };
  document.querySelectorAll('[data-auth-view]').forEach(button=>button.onclick=()=>show(button.dataset.authView));
  document.querySelector('#loginForm').onsubmit=event=>{
    event.preventDefault();
    const user=document.querySelector('#loginUser').value.trim().toLowerCase();
    const password=document.querySelector('#loginPassword').value;
    const account=getAccounts().find(item=>item.user.toLowerCase()===user&&item.password===password);
    if(account){enter(account,document.querySelector('#rememberLogin').checked);return;}
    document.querySelector('#loginError').textContent='Usuário ou senha inválidos. Crie uma conta se este for seu primeiro acesso.';
  };
  document.querySelector('#registerForm').onsubmit=event=>{
    event.preventDefault();
    const name=document.querySelector('#registerName').value.trim();
    const user=document.querySelector('#registerUser').value.trim();
    const password=document.querySelector('#registerPassword').value;
    const confirmation=document.querySelector('#registerConfirm').value;
    const accounts=getAccounts();
    const error=document.querySelector('#registerError');
    if(user.length<3){error.textContent='O usuário precisa ter ao menos 3 caracteres.';return;}
    if(password!==confirmation){error.textContent='As senhas não conferem.';return;}
    if(accounts.some(item=>item.user.toLowerCase()===user.toLowerCase())){error.textContent='Este usuário já está em uso.';return;}
    const account={name,user,password};
    setAccounts([...accounts,account]);
    enter(account,true);
  };
  document.querySelectorAll('.toggle-password').forEach(button=>button.onclick=()=>{
    const input=button.previousElementSibling;
    input.type=input.type==='password'?'text':'password';
  });
  document.querySelector('#logoutBtn').onclick=()=>{
    localStorage.removeItem('techflow-auth');sessionStorage.removeItem('techflow-auth');
    document.querySelector('#loginForm').reset();show('login');loginScreen.classList.remove('hidden');
  };
});
