import React from 'react';
import { Loader } from './Loader';
import { motion } from 'motion/react';

interface LoadingScreenProps {
  message?: string;
  fullPage?: boolean;
}

export const LoadingScreen: React.FC<LoadingScreenProps> = ({ 
  message = "Loading...", 
  fullPage = false 
}) => {
  const content = (
    <div className="flex flex-col items-center justify-center space-y-4">
      <div className="relative">
        <Loader size={48} className="text-blue-600 relative z-10" />
        <motion.div
           className="absolute inset-0 rounded-full border-4 border-blue-50/50"
           initial={{ opacity: 0 }}
           animate={{ opacity: 1 }}
        />
        <motion.div
           className="absolute -inset-2 rounded-full border-2 border-dashed border-blue-200 animate-[spin_10s_linear_infinite]"
           initial={{ opacity: 0 }}
           animate={{ opacity: 1 }}
           transition={{ delay: 0.1 }}
        />
      </div>
      <motion.div 
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.2 }}
        className="flex flex-col items-center"
      >
        <span className="text-sm font-semibold text-gray-900 tracking-tight">
          {message}
        </span>
        <span className="text-xs text-gray-400 mt-1">Please wait a moment</span>
      </motion.div>
    </div>
  );

  if (fullPage) {
    return (
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-white/90 backdrop-blur-sm">
        {content}
      </div>
    );
  }

  return (
    <div className="w-full min-h-[400px] flex items-center justify-center bg-gray-50/30 rounded-xl border border-dashed border-gray-200 m-4">
      {content}
    </div>
  );
};
