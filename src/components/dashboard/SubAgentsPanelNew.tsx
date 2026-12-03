import React from 'react';
import { Bot } from 'lucide-react';

const dummyAgents = [
    {
        title: 'Opening the browser and getting Iron Man movie then playing for you now...',
        actionsName: 'tools call name'
    },
    {
        title: 'Opening the browser and getting Iron Man movie then playing for you now...',
        actionsName: 'tools call name'
    },
    {
        title: '',
        actionsName: 'Actions: 0'
    }
];

const SubAgentsPanelNew: React.FC = () => {
    return (
        <div className="flex-1 rounded-[2.5rem] border border-white/20 bg-transparent p-6 flex flex-col relative overflow-hidden">
            <h3 className="text-white/60 mb-6 font-medium">Sub Agents</h3>
            
            <div className="flex-1 overflow-y-auto custom-scrollbar-hidden flex flex-col gap-8">
                {dummyAgents.map((agent, index) => (
                    <div key={index} className="flex gap-4 items-start relative">
                        {/* Connecting Line between agents */}
                        {index < dummyAgents.length - 1 && (
                            <div className="absolute left-[34px] top-[70px] w-0.5 h-8 bg-white/10" />
                        )}
                        
                        {/* Status dot */}
                        <div className={`mt-2 w-2 h-2 rounded-full ${index < 2 ? 'bg-green-500' : 'bg-transparent'}`}></div>

                        {/* Avatar */}
                        <div className="shrink-0 w-16 h-16 border-2 border-white/20 rounded-2xl bg-black/40 flex flex-col items-center justify-center relative overlow-hidden">
                             {/* Abstract face */}
                             <div className="w-8 h-[2px] bg-white/50 mb-3 rounded"></div>
                             <div className="flex gap-2 mb-2">
                                  <div className="w-3 h-3 border border-white/50 rounded-full"></div>
                                  <div className="w-3 h-3 border border-white/50 rounded-full"></div>
                             </div>
                             <div className="absolute bottom-0 w-10 h-[10px] border-t-2 border-x-2 border-white/20 rounded-t-lg"></div>
                        </div>

                        {/* Data */}
                        <div className="flex-1 flex flex-col justify-center">
                             {agent.title && <p className="text-xs text-white/60 mb-2 leading-relaxed">{agent.title}</p>}
                             <span className="text-[10px] text-white/40">{agent.actionsName}</span>
                        </div>
                    </div>
                ))}
            </div>
        </div>
    );
};

export default SubAgentsPanelNew;
