
import React, { useState } from 'react';
import { PieChart, Mail, Lock, LogIn, ChevronLeft, Send } from 'lucide-react';
import { loginWithEmail, signInWithGoogle, sendPasswordResetEmail, auth } from '../../lib/firebase';
import { Loader } from '../Shared/UI/Loader';

interface LoginScreenProps {
  onLogin: () => void;
  externalError?: string | null;
}

export const LoginScreen: React.FC<LoginScreenProps> = ({ onLogin, externalError }) => {
  const [mode, setMode] = useState<'options' | 'email' | 'forgot'>('options');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const handleDebugLogin = async (debugEmail: string, debugName: string) => {
    setLoading(true);
    setError(null);
    const pass = 'AgencyOS2026!';
    try {
      // Try to login first
      await loginWithEmail(debugEmail, pass);
      onLogin();
    } catch (err: any) {
      // If user doesn't exist, try to create them
      if (err.code === 'auth/user-not-found' || err.code === 'auth/invalid-credential') {
        try {
          const { createUserWithEmailAndPassword, auth: firebaseAuth } = await import('../../lib/firebase');
          const { updateProfile } = await import('firebase/auth');
          
          const userCred = await createUserWithEmailAndPassword(firebaseAuth, debugEmail, pass);
          await updateProfile(userCred.user, { displayName: debugName });
          
          // Login after creation
          await loginWithEmail(debugEmail, pass);
          onLogin();
        } catch (createErr: any) {
          setError(createErr.message || 'Failed to auto-provision debug account');
        }
      } else {
        setError(err.message || 'Failed to sign in');
      }
    } finally {
      setLoading(false);
    }
  };

  const handleEmailLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      await loginWithEmail(email, password);
      onLogin();
    } catch (err: any) {
      setError(err.message || 'Failed to sign in');
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleLogin = async () => {
    try {
      await signInWithGoogle();
      onLogin();
    } catch (err: any) {
      setError(err.message || 'Failed to sign in with Google');
    }
  };

  const handleForgotPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    setMessage(null);
    try {
      await sendPasswordResetEmail(auth, email);
      setMessage('Password reset email sent! Please check your inbox.');
    } catch (err: any) {
      setError(err.message || 'Failed to send reset email');
    } finally {
      setLoading(false);
    }
  };

  const displayError = error || externalError;

  return (
    <div className="min-h-screen bg-gray-50 flex flex-col items-center justify-center p-4">
      <div className="bg-white rounded-2xl shadow-xl border border-gray-200 max-w-md w-full p-8 space-y-8 animate-scale-in">
        
        <div className="text-center">
          <div className="w-16 h-16 bg-blue-600 rounded-2xl flex items-center justify-center mx-auto mb-4 shadow-lg shadow-blue-200">
            <PieChart className="w-8 h-8 text-white" />
          </div>
          <h1 className="text-3xl font-bold text-gray-900 tracking-tight">AgencyOS</h1>
          <p className="text-gray-500 mt-2">Sign in to manage your agency</p>
        </div>

        {displayError && (
          <div className="p-3 bg-red-50 border border-red-100 rounded-xl text-red-600 text-sm animate-shake">
            {displayError}
          </div>
        )}

        {message && (
          <div className="p-3 bg-emerald-50 border border-emerald-100 rounded-xl text-emerald-600 text-sm">
            {message}
          </div>
        )}

        {mode === 'options' && (
          <div className="space-y-4">
            <button
              onClick={handleGoogleLogin}
              className="w-full flex items-center justify-center gap-3 p-4 bg-white border border-gray-300 rounded-xl font-bold text-gray-700 hover:bg-gray-50 transition-all hover:shadow-md active:scale-[0.98]"
            >
              <img src="https://www.gstatic.com/firebasejs/ui/2.0.0/images/auth/google.svg" alt="Google" className="w-5 h-5" referrerPolicy="no-referrer" />
              Sign in with Google
            </button>

            <div className="relative">
              <div className="absolute inset-0 flex items-center"><span className="w-full border-t border-gray-200"></span></div>
              <div className="relative flex justify-center text-xs uppercase"><span className="bg-white px-2 text-gray-400">Or continue with</span></div>
            </div>

            <button
              onClick={() => setMode('email')}
              className="w-full flex items-center justify-center gap-3 p-4 bg-gray-900 text-white rounded-xl font-bold hover:bg-gray-800 transition-all shadow-lg active:scale-[0.98]"
            >
              <Mail className="w-5 h-5" />
              Email & Password
            </button>

            {/* Debug Logins Section */}
            <div className="pt-6 border-t border-gray-100">
               <div className="flex items-center justify-center gap-2 mb-4">
                  <div className="h-px bg-gray-100 flex-1"></div>
                  <span className="text-[10px] font-black text-gray-400 uppercase tracking-widest">Debug Accounts</span>
                  <div className="h-px bg-gray-100 flex-1"></div>
               </div>
               <div className="grid grid-cols-2 gap-3">
                  <button 
                    onClick={() => handleDebugLogin('ron@agency.com', 'Ron Swanson')}
                    className="p-3 bg-blue-50 border border-blue-100 rounded-xl text-left hover:bg-blue-100 transition-colors group"
                  >
                    <p className="text-[10px] font-black text-blue-600 uppercase tracking-tighter mb-0.5">Admin</p>
                    <p className="text-xs font-bold text-gray-900 group-hover:text-blue-700">Ron Swanson</p>
                  </button>
                  <button 
                    onClick={() => handleDebugLogin('leslie@agency.com', 'Leslie Knope')}
                    className="p-3 bg-purple-50 border border-purple-100 rounded-xl text-left hover:bg-purple-100 transition-colors group"
                  >
                    <p className="text-[10px] font-black text-purple-600 uppercase tracking-tighter mb-0.5">Manager</p>
                    <p className="text-xs font-bold text-gray-900 group-hover:text-purple-700">Leslie Knope</p>
                  </button>
                  <button 
                    onClick={() => handleDebugLogin('tom@agency.com', 'Tom Haverford')}
                    className="p-3 bg-emerald-50 border border-emerald-100 rounded-xl text-left hover:bg-emerald-100 transition-colors group"
                  >
                    <p className="text-[10px] font-black text-emerald-600 uppercase tracking-tighter mb-0.5">Developer</p>
                    <p className="text-xs font-bold text-gray-900 group-hover:text-emerald-700">Tom Haverford</p>
                  </button>
                  <button 
                    onClick={() => handleDebugLogin('ben@agency.com', 'Ben Wyatt')}
                    className="p-3 bg-amber-50 border border-amber-100 rounded-xl text-left hover:bg-amber-100 transition-colors group"
                  >
                    <p className="text-[10px] font-black text-amber-600 uppercase tracking-tighter mb-0.5">Staff</p>
                    <p className="text-xs font-bold text-gray-900 group-hover:text-amber-700">Ben Wyatt</p>
                  </button>
               </div>
               <p className="text-[9px] text-gray-400 text-center mt-3 font-medium italic">
                 Note: These accounts will be auto-created if they don't exist.
               </p>
            </div>
          </div>
        )}

        {mode === 'email' && (
          <form onSubmit={handleEmailLogin} className="space-y-4">
            <div>
              <label className="block text-xs font-bold text-gray-500 uppercase tracking-wider mb-1 px-1">Email Address</label>
              <div className="relative">
                <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
                <input
                  required
                  type="email"
                  className="w-full pl-10 pr-4 py-3 bg-gray-50 border border-gray-200 rounded-xl text-sm focus:bg-white focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 outline-none transition-all"
                  placeholder="name@company.com"
                  value={email}
                  onChange={e => setEmail(e.target.value)}
                />
              </div>
            </div>

            <div>
              <div className="flex justify-between items-center px-1 mb-1">
                <label className="block text-xs font-bold text-gray-500 uppercase tracking-wider">Password</label>
                <button 
                  type="button" 
                  onClick={() => setMode('forgot')}
                  className="text-[10px] font-bold text-blue-600 hover:text-blue-700"
                >
                  Forgot Password?
                </button>
              </div>
              <div className="relative">
                <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
                <input
                  required
                  type="password"
                  className="w-full pl-10 pr-4 py-3 bg-gray-50 border border-gray-200 rounded-xl text-sm focus:bg-white focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 outline-none transition-all"
                  placeholder="••••••••"
                  value={password}
                  onChange={e => setPassword(e.target.value)}
                />
              </div>
            </div>

            <button
              disabled={loading}
              type="submit"
              className="w-full flex items-center justify-center gap-2 p-4 bg-blue-600 text-white rounded-xl font-bold hover:bg-blue-700 transition-all shadow-lg shadow-blue-200 active:scale-[0.98] disabled:opacity-50"
            >
              {loading ? (
                <div className="flex items-center gap-2">
                  <Loader size={20} className="text-white" />
                  <span>Signing in...</span>
                </div>
              ) : (
                <>
                  <LogIn className="w-5 h-5" />
                  <span>Sign In</span>
                </>
              )}
            </button>

            <button
              onClick={() => setMode('options')}
              type="button"
              className="w-full text-sm text-gray-500 font-medium hover:text-gray-700 flex items-center justify-center gap-1 mt-2"
            >
              <ChevronLeft className="w-4 h-4" />
              Back to other options
            </button>
          </form>
        )}

        {mode === 'forgot' && (
          <form onSubmit={handleForgotPassword} className="space-y-4">
            <div>
              <label className="block text-xs font-bold text-gray-500 uppercase tracking-wider mb-1 px-1">Registered Email Address</label>
              <div className="relative">
                <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
                <input
                  required
                  type="email"
                  className="w-full pl-10 pr-4 py-3 bg-gray-50 border border-gray-200 rounded-xl text-sm focus:bg-white focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 outline-none transition-all"
                  placeholder="name@company.com"
                  value={email}
                  onChange={e => setEmail(e.target.value)}
                />
              </div>
            </div>

            <button
              disabled={loading}
              type="submit"
              className="w-full flex items-center justify-center gap-2 p-4 bg-blue-600 text-white rounded-xl font-bold hover:bg-blue-700 transition-all shadow-lg shadow-blue-200 active:scale-[0.98] disabled:opacity-50"
            >
              {loading ? (
                <div className="flex items-center gap-2">
                  <Loader size={20} className="text-white" />
                  <span>Sending...</span>
                </div>
              ) : (
                <>
                  <Send className="w-5 h-5" />
                  <span>Send Reset Link</span>
                </>
              )}
            </button>

            <button
              onClick={() => setMode('email')}
              type="button"
              className="w-full text-sm text-gray-500 font-medium hover:text-gray-700 flex items-center justify-center gap-1 mt-2"
            >
              <ChevronLeft className="w-4 h-4" />
              Back to login
            </button>
          </form>
        )}

        <div className="text-xs text-gray-400 text-center">
          Access is restricted to authorized agency staff members.
        </div>
      </div>
    </div>
  );
};
