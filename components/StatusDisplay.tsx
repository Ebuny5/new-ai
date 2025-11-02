
import React from 'react';
import { FusedAnalysis, PalmScanResult } from '../types';
import { STATUS_DETAILS, CameraIcon } from '../constants';

interface StatusDisplayProps {
    analysis: FusedAnalysis | null;
    eda: number | null;
    palmResult: PalmScanResult;
    onScan: () => void;
    isAnalyzing: boolean;
}

const StatusDisplay: React.FC<StatusDisplayProps> = ({ analysis, eda, palmResult, onScan, isAnalyzing }) => {
    const status = analysis?.status;
    const details = status ? STATUS_DETAILS[status] : null;

    return (
        <div className="w-full max-w-4xl mx-auto mb-8 bg-slate-800/50 p-6 rounded-lg border border-slate-700 flex flex-col sm:flex-row items-center gap-6">
            <div className="flex-shrink-0">
                {details && status ? (
                    <div className={`relative w-24 h-24 rounded-full flex items-center justify-center ${details.color} ring-4 ${details.ringColor}`}>
                        <span className="text-white font-bold text-lg text-center leading-tight">{status}</span>
                    </div>
                ) : (
                    <div className="w-24 h-24 rounded-full flex items-center justify-center bg-slate-700 ring-4 ring-slate-600/30">
                        <span className="text-slate-400 text-sm">Awaiting</span>
                    </div>
                )}
            </div>
            <div className="flex-grow text-center sm:text-left">
                <h2 className="text-xl font-bold text-slate-200 mb-1">
                    {status ? `Status: ${status}` : 'Combined Analysis'}
                </h2>
                <p className="text-slate-400 mb-3">
                    {analysis?.explanation ?? 'Simulate a reading and scan your palm for a full analysis.'}
                </p>
                <div className="flex flex-col sm:flex-row gap-2 sm:gap-4 text-sm text-slate-300 justify-center sm:justify-start">
                    <span>EDA: <strong className={details?.textColor || ''}>{eda !== null ? `${eda.toFixed(2)} μS` : 'N/A'}</strong></span>
                    <span>Palm Scan: <strong className={details?.textColor || ''}>{palmResult}</strong></span>
                </div>
            </div>
            <div className="flex-shrink-0">
                 <button
                    onClick={onScan}
                    disabled={eda === null || isAnalyzing}
                    className="w-full sm:w-auto py-3 px-6 text-base font-bold rounded-lg bg-sky-600 hover:bg-sky-500 disabled:bg-slate-700 disabled:cursor-not-allowed transition-all duration-300 shadow-lg shadow-sky-600/30 flex items-center justify-center gap-2"
                    aria-label="Scan Palm"
                 >
                    {isAnalyzing ? (
                         <>
                            <div className="animate-spin rounded-full h-5 w-5 border-b-2 border-white"></div>
                            Analyzing...
                         </>
                    ) : (
                        <>
                            <CameraIcon className="w-5 h-5" />
                            Scan Palm
                        </>
                    )}
                 </button>
            </div>
        </div>
    );
};

export default StatusDisplay;
