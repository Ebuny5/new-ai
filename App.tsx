import React, { useState, useEffect, useCallback } from 'react';
import { SensorReading, SimulationMode, PalmScanResult, FusedAnalysis } from './types';
import { generateSensorReading, analyzePalmImage, getFusedStatus } from './services/geminiService';
import SensorDisplayCard from './components/SensorDisplayCard';
import JsonOutput from './components/JsonOutput';
import ModeInfo from './components/ModeInfo';
import StatusDisplay from './components/StatusDisplay';
import PalmScanner from './components/PalmScanner';
import { HeartIcon, EdaIcon, MODE_DETAILS } from './constants';

const App: React.FC = () => {
  const [sensorData, setSensorData] = useState<SensorReading | null>(null);
  const [loadingMode, setLoadingMode] = useState<SimulationMode | null>('Resting');
  const [error, setError] = useState<string | null>(null);

  const [isScanning, setIsScanning] = useState(false);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [palmScanResult, setPalmScanResult] = useState<PalmScanResult>('Not Scanned');
  const [fusedAnalysis, setFusedAnalysis] = useState<FusedAnalysis | null>(null);

  const fetchSensorData = useCallback(async (mode: SimulationMode) => {
    setLoadingMode(mode);
    setError(null);
    setFusedAnalysis(null);
    setPalmScanResult('Not Scanned');
    try {
      const data = await generateSensorReading(mode);
      setSensorData(data);
    } catch (err: any) {
      setError(err.message || 'An unknown error occurred.');
      setSensorData(null);
    } finally {
      setLoadingMode(null);
    }
  }, []);

  useEffect(() => {
    fetchSensorData('Resting');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  
  const handleCapture = useCallback(async (base64ImageData: string) => {
    setIsScanning(false);
    if (!sensorData) return;

    setIsAnalyzing(true);
    setError(null);
    try {
        const analysis = await analyzePalmImage(base64ImageData);
        setPalmScanResult(analysis);

        const status = await getFusedStatus(sensorData.EDA_uS, analysis);
        setFusedAnalysis(status);
    } catch (err: any) {
        setError(err.message || 'An analysis error occurred.');
        setPalmScanResult('Not Scanned');
        setFusedAnalysis(null);
    } finally {
        setIsAnalyzing(false);
    }
  }, [sensorData]);


  const currentMode: SimulationMode = sensorData?.sim_mode || 'Resting';
  const modeDetails = MODE_DETAILS[currentMode];

  const MainContent: React.FC = () => {
    if (loadingMode && !sensorData) {
      return (
        <div className="text-center p-10">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-sky-400 mx-auto"></div>
          <p className="mt-4 text-slate-400">Initializing simulation for {loadingMode} state...</p>
        </div>
      );
    }

    if (error && !sensorData) { // Only show big error if no data at all
      return (
        <div className="text-center p-10 bg-red-900/20 border border-red-500/50 rounded-lg">
          <h3 className="text-red-400 font-semibold text-lg">Simulation Failed</h3>
          <p className="text-slate-300 mt-2">{error}</p>
        </div>
      );
    }

    if (sensorData) {
      return (
        <>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-8">
            <SensorDisplayCard
              icon={<HeartIcon className="w-10 h-10" />}
              label="Heart Rate"
              value={sensorData.HR_bpm}
              unit="bpm"
              colorClass={modeDetails.textColor}
            />
            <SensorDisplayCard
              icon={<EdaIcon className="w-10 h-10" />}
              label="Electrodermal Activity"
              value={sensorData.EDA_uS}
              unit="μS"
              colorClass={modeDetails.textColor}
            />
          </div>
          {error && <div className="text-center text-red-400 mb-4">{error}</div>}
          <JsonOutput data={sensorData} />
        </>
      );
    }
    return null;
  }

  return (
    <>
      {isScanning && <PalmScanner onCapture={handleCapture} onClose={() => setIsScanning(false)} />}
      <div className="min-h-screen bg-slate-900 text-white p-4 sm:p-8 flex flex-col items-center">
        <header className="text-center mb-8">
          <h1 className="text-4xl sm:text-5xl font-extrabold bg-clip-text text-transparent bg-gradient-to-r from-sky-400 to-indigo-500 mb-2">
            Wearable Sensor Simulator
          </h1>
          <p className="text-slate-400 max-w-2xl">
            Generate sensor data and use multimodal analysis to assess stress levels.
          </p>
        </header>
        
        <main className="w-full max-w-4xl flex-grow">
          <ModeInfo />
          <StatusDisplay
            analysis={fusedAnalysis}
            eda={sensorData?.EDA_uS ?? null}
            palmResult={palmScanResult}
            onScan={() => setIsScanning(true)}
            isAnalyzing={isAnalyzing}
          />
          <MainContent />
        </main>

        <footer className="w-full max-w-4xl mt-8 sticky bottom-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              {(Object.keys(MODE_DETAILS) as SimulationMode[]).map((mode) => {
                  const details = MODE_DETAILS[mode];
                  const isLoading = loadingMode === mode;
                  return (
                      <button
                          key={mode}
                          onClick={() => fetchSensorData(mode)}
                          disabled={!!loadingMode || isAnalyzing}
                          className={`w-full py-3 px-4 text-base font-bold rounded-lg text-white ${details.color} hover:opacity-90 disabled:bg-slate-700 disabled:text-slate-400 disabled:cursor-not-allowed transition-all duration-300 shadow-lg flex items-center justify-center`}
                      >
                          {isLoading ? (
                              <>
                              <div className="animate-spin rounded-full h-5 w-5 border-b-2 border-white mr-2"></div>
                              <span>Simulating...</span>
                              </>
                          ) : (
                              `Simulate ${mode}`
                          )}
                      </button>
                  )
              })}
          </div>
        </footer>
      </div>
    </>
  );
};

export default App;