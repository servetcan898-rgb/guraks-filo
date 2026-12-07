import React, { useState } from 'react';
import { motion } from 'framer-motion';
import { Car, Key, Mail, ArrowRight, Sun, Moon } from 'lucide-react';
import { useAuthStore } from '../store/authStore';
import { useThemeStore } from '../store/themeStore';

export const Login = () => {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const login = useAuthStore(state => state.login);
  const { isDark, toggleTheme } = useThemeStore();

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (email && password) {
      login(email);
    }
  };

  return (
    <div className="min-h-[100dvh] bg-background flex text-foreground">
      
      {/* Left Pane - Abstract Animated Logo & Branding */}
      <div className="hidden lg:flex lg:w-1/2 relative overflow-hidden bg-card border-r border-border">
        
        {/* Abstract Fluid Background Orbs */}
        <div className="absolute inset-0 bg-background z-0" />
        <motion.div 
          animate={{ 
            x: [0, 100, 0],
            y: [0, -50, 0],
            scale: [1, 1.2, 1]
          }}
          transition={{ duration: 15, repeat: Infinity, ease: "easeInOut" }}
          className="absolute top-[-10%] left-[-10%] w-[500px] h-[500px] bg-primary/20 rounded-full blur-[120px] z-0"
        />
        <motion.div 
          animate={{ 
            x: [0, -100, 0],
            y: [0, 50, 0],
            scale: [1, 1.5, 1]
          }}
          transition={{ duration: 20, repeat: Infinity, ease: "easeInOut" }}
          className="absolute bottom-[-10%] right-[-10%] w-[600px] h-[600px] bg-orange-500/20 rounded-full blur-[150px] z-0"
        />

        {/* Floating Abstract Logo */}
        <div className="relative z-20 w-full h-full flex flex-col items-center justify-center p-16">
          <motion.div
            animate={{ y: [-15, 15, -15], rotate: [-2, 2, -2] }}
            transition={{ duration: 6, repeat: Infinity, ease: "easeInOut" }}
            className="w-48 h-48 bg-gradient-to-br from-primary to-orange-500 rounded-[3rem] flex items-center justify-center shadow-2xl shadow-primary/40 border border-white/20 mb-12 relative group cursor-pointer"
          >
            {/* Inner glass effect */}
            <div className="absolute inset-3 bg-black/20 rounded-[2.5rem] backdrop-blur-md border border-white/10 transition-all duration-500 group-hover:inset-4" />
            <Car className="text-white w-24 h-24 relative z-10 drop-shadow-2xl transition-transform duration-500 group-hover:scale-110" />
          </motion.div>
          
          <motion.div
            initial={{ opacity: 0, y: 30 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.2, duration: 0.8 }}
            className="text-center"
          >
            <h1 className="text-6xl font-black text-foreground mb-6 tracking-tighter">
              Güraks <span className="text-transparent bg-clip-text bg-gradient-to-r from-primary to-orange-400">Filo</span>
            </h1>
            
            <p className="text-foreground/60 text-xl max-w-md mx-auto font-medium leading-relaxed">
              Tüm araçlarınızı ve operasyonel süreçlerinizi tek noktadan dijitalleştirin.
            </p>
          </motion.div>
        </div>
      </div>

      {/* Right Pane - Login Form */}
      <div className="w-full lg:w-1/2 flex items-center justify-center px-5 py-4 sm:p-8 relative overflow-hidden bg-background">
        
        {/* Theme Toggle Button */}
        <button
          onClick={toggleTheme}
          type="button"
          className="absolute top-4 right-4 sm:top-6 sm:right-6 p-2.5 sm:p-3 rounded-2xl bg-card border border-border text-foreground/80 hover:text-foreground hover:bg-accent transition-all hover:scale-105 active:scale-95 shadow-xl shadow-primary/5 z-50"
        >
          {isDark ? <Sun className="w-5 h-5 sm:w-6 sm:h-6" /> : <Moon className="w-5 h-5 sm:w-6 sm:h-6" />}
        </button>

        {/* Subtle background glow for right pane */}
        <div className="absolute top-0 right-0 w-[600px] h-[600px] bg-primary/5 rounded-full blur-[120px] pointer-events-none" />
        
        <div className="w-full max-w-md relative z-10">
          <motion.div 
            initial={{ opacity: 0, x: 20 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ duration: 0.6, ease: "easeOut" }}
          >
            {/* Mobile Logo */}
            <div className="lg:hidden flex flex-col items-center mb-4 sm:mb-10">
              <div className="w-14 h-14 sm:w-20 sm:h-20 bg-gradient-to-br from-primary to-orange-500 rounded-2xl sm:rounded-3xl flex items-center justify-center mb-2.5 sm:mb-6 shadow-xl shadow-primary/30 relative">
                <div className="absolute inset-1 sm:inset-1.5 bg-black/20 rounded-xl sm:rounded-2xl backdrop-blur-sm border border-white/10" />
                <Car className="text-white w-7 h-7 sm:w-10 sm:h-10 relative z-10" />
              </div>
              <h1 className="text-2xl sm:text-3xl font-black bg-clip-text text-transparent bg-gradient-to-r from-primary to-orange-400 tracking-tight">
                Güraks Filo
              </h1>
            </div>

            <h2 className="text-2xl sm:text-3xl font-extrabold mb-1.5 sm:mb-3 tracking-tight text-center lg:text-left">Hoş Geldiniz 👋</h2>
            <p className="text-foreground/60 mb-5 sm:mb-10 font-medium text-sm sm:text-lg text-center lg:text-left">Lütfen bilgilerinizi girerek sisteme erişin.</p>

            <form onSubmit={handleSubmit} className="space-y-3.5 sm:space-y-6">
              <div>
                <label className="block text-sm font-bold mb-1.5 sm:mb-2 text-foreground/80">E-posta Adresi</label>
                <div className="relative group">
                  <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none transition-colors group-focus-within:text-primary text-foreground/40">
                    <Mail className="h-5 w-5" />
                  </div>
                  <input 
                    type="email" 
                    value={email}
                    onChange={e => setEmail(e.target.value)}
                    className="w-full pl-12 pr-4 py-3 sm:py-4 bg-card border-2 border-border rounded-2xl focus:ring-4 focus:ring-primary/10 focus:border-primary outline-none transition-all placeholder:text-foreground/30 font-semibold text-sm sm:text-base"
                    placeholder="ornek@guraks.com"
                    required
                  />
                </div>
              </div>

              <div>
                <label className="block text-sm font-bold mb-1.5 sm:mb-2 text-foreground/80">Şifre</label>
                <div className="relative group">
                  <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none transition-colors group-focus-within:text-primary text-foreground/40">
                    <Key className="h-5 w-5" />
                  </div>
                  <input 
                    type="password" 
                    value={password}
                    onChange={e => setPassword(e.target.value)}
                    className="w-full pl-12 pr-4 py-3 sm:py-4 bg-card border-2 border-border rounded-2xl focus:ring-4 focus:ring-primary/10 focus:border-primary outline-none transition-all placeholder:text-foreground/30 font-semibold text-sm sm:text-base"
                    placeholder="••••••••"
                    required
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5 pb-1 sm:mt-2 sm:pb-4 w-full">
                <label className="flex items-center gap-3 cursor-pointer group shrink-0">
                  <div className="relative flex items-center justify-center">
                    <input type="checkbox" className="peer w-5 h-5 rounded-lg border-2 border-border appearance-none checked:bg-primary checked:border-primary transition-all bg-background cursor-pointer" />
                    <div className="absolute text-primary-foreground opacity-0 peer-checked:opacity-100 pointer-events-none">
                      <svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="3">
                        <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                      </svg>
                    </div>
                  </div>
                  <span className="text-sm font-bold text-foreground/70 group-hover:text-foreground transition-colors whitespace-nowrap">Beni Hatırla</span>
                </label>
                <a href="#" className="text-sm font-bold text-primary hover:text-orange-400 transition-colors whitespace-nowrap shrink-0">Şifremi unuttum</a>
              </div>

              <motion.button 
                whileHover={{ scale: 1.02, translateY: -2 }}
                whileTap={{ scale: 0.98 }}
                type="submit"
                className="w-full py-3.5 sm:py-4 bg-primary text-primary-foreground rounded-2xl font-bold text-base sm:text-lg shadow-xl shadow-primary/25 flex items-center justify-center gap-3 hover:shadow-primary/40 transition-all"
              >
                Giriş Yap
                <ArrowRight className="w-5 h-5 sm:w-6 sm:h-6" />
              </motion.button>
            </form>
          </motion.div>

          <p className="text-center text-[11px] sm:text-xs font-semibold text-foreground/60 mt-3 sm:mt-4 bg-accent/50 border border-border rounded-xl px-3 py-2">
            İnceleme girişi için herhangi bir e-posta ve şifre yazabilirsiniz. Sistem 20 örnek araç ve örnek operasyon verisiyle yüklüdür.
          </p>

          <p className="text-center text-xs sm:text-sm font-bold text-foreground/30 mt-3 sm:mt-8">
            © 2026 Güraks Filo Yönetim Sistemleri
          </p>
        </div>
      </div>
    </div>
  );
};
