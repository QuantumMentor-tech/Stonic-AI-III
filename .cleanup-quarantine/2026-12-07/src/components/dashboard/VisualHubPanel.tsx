import React from 'react';
import { Download } from 'lucide-react';

const VisualHubPanel: React.FC = () => {
    return (
        <div className="flex-1 rounded-[2.5rem] border border-j-cyan/20 bg-[#162130] shadow-[0_0_30px_rgba(0,133,255,0.05)] p-6 relative overflow-hidden flex flex-col">
            <div className="flex justify-between items-center z-10 w-full mb-6">
                 <h3 className="text-[#4b637b] text-sm font-semibold tracking-wider">Visual Hub</h3>
                 <button className="p-1.5 text-[#4b637b] hover:text-white transition-colors bg-black/20 rounded-lg">
                     <Download size={16} />
                 </button>
            </div>

            {/* Diagram Area */}
            <div className="flex-1 flex flex-col items-center justify-center relative w-full pointer-events-none">
                 
                 {/* Top Box */}
                 <div className="w-[100px] h-[50px] border-2 border-[#3b526f] rounded-xl bg-transparent mb-12"></div>
                 
                 {/* Arrow Down */}
                 <svg className="absolute top-[80px] w-4 h-12 stroke-[#3b526f]" fill="none" viewBox="0 0 24 48">
                      <path d="M12 0 L12 40" strokeWidth="2" />
                      <path d="M4 32 L12 40 L20 32" strokeWidth="2" />
                 </svg>
                 
                 {/* Circle Node */}
                 <div className="w-[48px] h-[48px] border-2 border-[#3b526f] rounded-full bg-transparent mb-12"></div>

                 {/* Arrow Slanted Left */}
                 <svg className="absolute top-[180px] left-[50%] -translate-x-[60px] w-12 h-16 stroke-[#3b526f]" fill="none" viewBox="0 0 48 64">
                      <path d="M48 0 L12 50" strokeWidth="2" />
                      <path d="M4 42 L12 50 L20 54" strokeWidth="2" />
                 </svg>

                 {/* Arrow Slanted Right */}
                 <svg className="absolute top-[180px] right-[50%] -translate-x-[-60px] w-12 h-16 stroke-[#3b526f]" fill="none" viewBox="0 0 48 64">
                      <path d="M0 0 L36 50" strokeWidth="2" />
                      <path d="M28 54 L36 50 L44 42" strokeWidth="2" />
                 </svg>

                 {/* Bottom Row */}
                 <div className="flex w-full max-w-[200px] justify-between z-10">
                      <div className="w-[60px] h-[25px] border-2 border-[#3b526f] rounded-lg bg-transparent"></div>
                      <div className="w-[60px] h-[25px] border-2 border-[#3b526f] rounded-lg bg-transparent mt-4"></div>
                 </div>

            </div>
        </div>
    );
};

export default VisualHubPanel;
