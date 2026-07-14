import React from 'react';
import { Outlet, Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { logout } from '../firebase';
import { LayoutDashboard, Upload, Settings, History, LogOut, Hexagon, Moon, Sun } from 'lucide-react';
import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';
import { motion, AnimatePresence } from 'motion/react';
import { useTheme } from '../contexts/ThemeContext';

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export const Layout: React.FC = () => {
  const { user } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const location = useLocation();
  const navigate = useNavigate();
  const [isSidebarOpen, setIsSidebarOpen] = React.useState(true);

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  const navItems = [
    { path: '/', label: 'Dashboard', icon: LayoutDashboard },
    { path: '/upload', label: 'Upload Planilha', icon: Upload },
    { path: '/history', label: 'Histórico', icon: History },
    { path: '/settings', label: 'Configurações', icon: Settings },
  ];

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-900 flex flex-col md:flex-row font-sans overflow-hidden transition-colors duration-200">
      {/* Sidebar */}
      <aside 
        className={cn(
          "bg-white dark:bg-slate-800 border-r border-slate-200 dark:border-slate-700 flex flex-col shadow-sm z-20 transition-all duration-300 ease-in-out relative",
          isSidebarOpen ? "w-full md:w-64" : "w-full md:w-20"
        )}
      >
        <button
          onClick={() => setIsSidebarOpen(!isSidebarOpen)}
          className="absolute -right-3 top-8 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-full p-1 shadow-sm text-slate-400 dark:text-slate-500 hover:text-amber-500 dark:hover:text-amber-400 z-30 hidden md:block"
        >
          <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={cn("transition-transform duration-300", !isSidebarOpen && "rotate-180")}>
            <path d="m15 18-6-6 6-6"/>
          </svg>
        </button>

        <div className={cn("p-6 flex items-center gap-3", !isSidebarOpen && "md:justify-center md:px-0")}>
          <div className="w-10 h-10 bg-amber-500 rounded-xl flex items-center justify-center shadow-md shadow-amber-200 dark:shadow-none shrink-0 relative overflow-hidden">
            <Hexagon className="w-6 h-6 text-slate-900 absolute" strokeWidth={2.5} />
            <div className="w-2 h-2 bg-slate-900 rounded-full absolute z-10"></div>
          </div>
          <div className={cn("transition-opacity duration-200", !isSidebarOpen && "md:hidden")}>
            <h1 className="text-lg font-bold text-slate-900 dark:text-white tracking-tight leading-tight whitespace-nowrap">Bee Mesh</h1>
            <p className="text-xs text-slate-500 dark:text-slate-400 font-medium whitespace-nowrap">Pro Analytics</p>
          </div>
        </div>
        
        <nav className="flex-1 px-4 py-2 space-y-1.5 overflow-y-auto overflow-x-hidden">
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = location.pathname === item.path;
            return (
              <Link
                key={item.path}
                to={item.path}
                title={!isSidebarOpen ? item.label : undefined}
                className={cn(
                  "flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-all duration-200",
                  isActive 
                    ? "bg-amber-50 dark:bg-amber-500/10 text-amber-700 dark:text-amber-400 shadow-sm shadow-amber-100/50 dark:shadow-none" 
                    : "text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-700/50 hover:text-slate-900 dark:hover:text-white",
                  !isSidebarOpen && "md:justify-center"
                )}
              >
                <Icon className={cn("w-5 h-5 transition-colors shrink-0", isActive ? "text-amber-600 dark:text-amber-400" : "text-slate-400 dark:text-slate-500")} />
                <span className={cn("transition-opacity duration-200 whitespace-nowrap", !isSidebarOpen && "md:hidden")}>
                  {item.label}
                </span>
              </Link>
            );
          })}
        </nav>

        <div className={cn("p-4 m-4 bg-slate-50 dark:bg-slate-900/50 rounded-2xl border border-slate-100 dark:border-slate-700 transition-all duration-300", !isSidebarOpen && "md:m-2 md:p-2")}>
          <div className={cn("flex items-center gap-3 mb-4", !isSidebarOpen && "md:justify-center md:mb-2")}>
            <div className="w-9 h-9 rounded-full bg-amber-100 dark:bg-amber-900/50 flex items-center justify-center text-amber-700 dark:text-amber-400 font-bold shadow-inner shrink-0">
              {user?.displayName?.charAt(0) || user?.email?.charAt(0) || 'U'}
            </div>
            <div className={cn("flex-1 min-w-0 transition-opacity duration-200", !isSidebarOpen && "md:hidden")}>
              <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">{user?.displayName || 'Usuário'}</p>
              <p className="text-xs text-slate-500 dark:text-slate-400 truncate">{user?.email}</p>
            </div>
          </div>
          <div className={cn("flex gap-2", !isSidebarOpen && "flex-col")}>
            <button
              onClick={toggleTheme}
              title="Alternar Tema"
              className={cn(
                "flex items-center justify-center p-2 rounded-xl text-slate-600 dark:text-slate-400 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700 transition-all shadow-sm",
                !isSidebarOpen ? "w-full" : "flex-1"
              )}
            >
              {theme === 'light' ? <Moon className="w-4 h-4" /> : <Sun className="w-4 h-4" />}
            </button>
            <button
              onClick={handleLogout}
              title="Sair da conta"
              className={cn(
                "flex items-center justify-center p-2 rounded-xl text-slate-600 dark:text-slate-400 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:bg-red-50 dark:hover:bg-red-900/20 hover:text-red-600 dark:hover:text-red-400 hover:border-red-100 dark:hover:border-red-900/30 transition-all shadow-sm",
                !isSidebarOpen ? "w-full" : "flex-1"
              )}
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>
      </aside>

      {/* Main Content */}
      <main className="flex-1 flex flex-col min-w-0 overflow-hidden bg-slate-50 dark:bg-slate-900 relative z-10 transition-colors duration-200">
        <div className="absolute top-0 left-0 w-full h-64 bg-gradient-to-b from-slate-100 dark:from-slate-800/50 to-transparent pointer-events-none"></div>
        <div className="flex-1 overflow-y-auto p-4 md:p-8 relative z-0">
          <AnimatePresence mode="wait">
            <motion.div
              key={location.pathname}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              transition={{ duration: 0.15, ease: "easeOut" }}
              className="h-full max-w-[1600px] w-full mx-auto"
            >
              <Outlet />
            </motion.div>
          </AnimatePresence>
        </div>
      </main>
    </div>
  );
};
