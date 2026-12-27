import React, { useState, useEffect, useCallback } from 'react';
import { api } from '../../services/api';
import { ImportBatch, DetectionJobStatus } from '../../types';
import { useToast } from '../../context/ToastContext';
import { Badge } from '../common/Badge';
import {
  Loader2,
  CheckCircle,
  AlertCircle,
  Zap,
  Database,
  Search,
  RefreshCw,
  ArrowRight,
} from 'lucide-react';

interface DetectionJobPollerProps {
  batch: ImportBatch;
  onComplete?: (job: DetectionJobStatus) => void;
  onClose?: () => void;
}

const PHASE_CONFIG: Record<string, { label: string; icon: React.ReactNode; color: string }> = {
  PRIOR_LEARNING: { label: 'Prior Learning', icon: <Database className="w-4 h-4" />, color: 'blue' },
  RULE_MATCH: { label: 'Rule Matching', icon: <Zap className="w-4 h-4" />, color: 'purple' },
  CLUSTERING: { label: 'Clustering', icon: <Search className="w-4 h-4" />, color: 'amber' },
  AUTO_CREATE: { label: 'Auto Create', icon: <ArrowRight className="w-4 h-4" />, color: 'indigo' },
  DONE: { label: 'Complete', icon: <CheckCircle className="w-4 h-4" />, color: 'emerald' },
  ERROR: { label: 'Error', icon: <AlertCircle className="w-4 h-4" />, color: 'rose' },
};

export const DetectionJobPoller: React.FC<DetectionJobPollerProps> = ({
  batch,
  onComplete,
  onClose,
}) => {
  const { success, error } = useToast();
  const [job, setJob] = useState<DetectionJobStatus | null>(null);
  const [isPolling, setIsPolling] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const fetchJob = useCallback(async () => {
    try {
      const data = await api.imports.getDetectionJob(batch.id);
      if (!data) {
        // If no job exists, we should probably start one
        await handleStartDetection();
        return;
      }
      setJob(data);
      setErrorMsg(null);

      if (data.phase === 'DONE' || data.phase === 'ERROR') {
        setIsPolling(false);
        if (data.phase === 'DONE') {
          success('Detection Complete', `Processed ${data.processedRecords} records, auto-tagged ${data.autoTaggedRecords}`);
          onComplete?.(data as DetectionJobStatus);
        } else {
          error('Detection Failed', data.error || 'Unknown error occurred');
          setErrorMsg(data.error || 'Detection failed');
        }
      }
    } catch (err: any) {
      console.error('Failed to fetch detection job:', err);
      setErrorMsg(err?.message || 'Failed to fetch detection status');
    }
  }, [batch.id, success, error, onComplete]);

  useEffect(() => {
    // Initial fetch
    fetchJob();

    // Poll every 2 seconds while not done
    const interval = setInterval(() => {
      if (isPolling && job?.phase !== 'DONE' && job?.phase !== 'ERROR') {
        fetchJob();
      }
    }, 2000);

    return () => clearInterval(interval);
  }, [fetchJob, isPolling, job?.phase]);

  const handleStartDetection = async () => {
    try {
      const newJob = await api.imports.startDetection(batch.id);
      setJob(newJob);
      setIsPolling(true);
      setErrorMsg(null);
    } catch (err: any) {
      error('Failed to start detection', err?.message);
      setErrorMsg(err?.message);
    }
  };

  const handleRetry = () => {
    setErrorMsg(null);
    handleStartDetection();
  };

  const handleClose = () => {
    setIsPolling(false);
    onClose?.();
  };

  if (!job) {
    return (
      <div className="bg-white p-6 rounded-3xl border border-slate-200/90 shadow-sm text-center">
        <Loader2 className="w-8 h-8 border-4 border-emerald-500 border-t-transparent rounded-full animate-spin mx-auto mb-3" />
        <p className="text-sm font-bold text-slate-700">Initializing detection...</p>
      </div>
    );
  }

  const phaseConfig = PHASE_CONFIG[job.phase || 'ERROR'];
  const isComplete = job.phase === 'DONE' || job.phase === 'ERROR';
  const progress = job.progress || 0;

  return (
    <div className="bg-white rounded-3xl border border-slate-200/90 shadow-sm overflow-hidden">
      {/* Header */}
      <div className="p-5 border-b border-slate-200 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className={`p-2.5 rounded-xl bg-${phaseConfig.color}-50 text-${phaseConfig.color}-600`}>
            {phaseConfig.icon}
          </div>
          <div>
            <h3 className="font-bold text-slate-900 text-base">Category Detection</h3>
            <p className="text-xs text-slate-500">Batch: {batch.fileName} ({batch.bankName})</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          {job.phase !== 'DONE' && job.phase !== 'ERROR' && (
            <Badge variant="amber" size="sm">
              <span className="flex items-center gap-1">
                <Loader2 className="w-3 h-3 animate-spin" />
                Processing
              </span>
            </Badge>
          )}
          {job.phase === 'DONE' && (
            <Badge variant="emerald" size="sm">
              <span className="flex items-center gap-1">
                <CheckCircle className="w-3 h-3" />
                Complete
              </span>
            </Badge>
          )}
          {job.phase === 'ERROR' && (
            <Badge variant="rose" size="sm">
              <span className="flex items-center gap-1">
                <AlertCircle className="w-3 h-3" />
                Error
              </span>
            </Badge>
          )}
        </div>
      </div>

      {/* Progress Bar */}
      <div className="p-5 border-b border-slate-200">
        <div className="flex items-center justify-between text-xs font-bold text-slate-600 mb-2">
          <span>Phase: {phaseConfig.label}</span>
          <span>{progress}%</span>
        </div>
        <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
          <div
            className={`h-full rounded-full transition-all duration-500 ${
              job.phase === 'ERROR' ? 'bg-rose-500' : `bg-${phaseConfig.color}-500`}
            `}
            style={{ width: `${progress}%` }}
          />
        </div>
      </div>

      {/* Stats Grid */}
      <div className="p-5 grid grid-cols-2 md:grid-cols-4 gap-4 border-b border-slate-200">
        <div className="bg-slate-50 p-3 rounded-2xl text-center">
          <p className="text-2xl font-bold text-slate-900">{job.totalRecords}</p>
          <p className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">Total Records</p>
        </div>
        <div className="bg-emerald-50 p-3 rounded-2xl text-center">
          <p className="text-2xl font-bold text-emerald-700">{job.autoTaggedRecords}</p>
          <p className="text-[10px] font-bold text-emerald-500 uppercase tracking-wider">Auto Tagged</p>
        </div>
        <div className="bg-amber-50 p-3 rounded-2xl text-center">
          <p className="text-2xl font-bold text-amber-700">{job.uncategorizedRecords}</p>
          <p className="text-[10px] font-bold text-amber-500 uppercase tracking-wider">Needs Review</p>
        </div>
        <div className="bg-blue-50 p-3 rounded-2xl text-center">
          <p className="text-2xl font-bold text-blue-700">{job.processedRecords}</p>
          <p className="text-[10px] font-bold text-blue-500 uppercase tracking-wider">Processed</p>
        </div>
      </div>

      {/* Phase Steps */}
      <div className="p-5 space-y-3">
        <p className="text-xs font-bold text-slate-600 uppercase tracking-wider">Detection Pipeline</p>
        <div className="space-y-2">
          {(Object.keys(PHASE_CONFIG) as (keyof typeof PHASE_CONFIG)[]).map((phase, index) => {
            const config = PHASE_CONFIG[phase];
            const isCurrent = phase === job?.phase;
            const isDone = ['PRIOR_LEARNING', 'RULE_MATCH', 'CLUSTERING', 'AUTO_CREATE', 'DONE', 'ERROR'].includes(phase) &&
              ['PRIOR_LEARNING', 'RULE_MATCH', 'CLUSTERING', 'AUTO_CREATE', 'DONE', 'ERROR'].includes(job?.phase || '') &&
              PHASE_CONFIG[phase]?.label !== undefined
                ? PHASE_CONFIG[job?.phase]?.label === PHASE_CONFIG[phase]?.label
                : false;

            return (
              <div
                key={phase}
                className={`flex items-center gap-3 p-2.5 rounded-xl transition-all ${
                  isCurrent ? `bg-${config.color}-50 border border-${config.color}-200` : 'bg-slate-50'
                }`}
              >
                <div className={`flex items-center justify-center w-7 h-7 rounded-lg text-xs font-bold ${
                  isDone ? `bg-${config.color}-500 text-white` :
                  isCurrent ? `bg-${config.color}-100 text-${config.color}-700` :
                  'bg-slate-200 text-slate-400'
                }`}>
                  {isDone ? <CheckCircle className="w-4 h-4" /> : index + 1}
                </div>
                <div className="flex items-center gap-2 flex-1">
                  {config.icon}
                  <span className={`text-xs font-bold ${
                    isCurrent ? `text-${config.color}-700` : 'text-slate-600'
                  }`}>
                    {config.label}
                  </span>
                  {isCurrent && (
                    <span className="text-[10px] font-bold text-emerald-600 bg-emerald-50 px-1.5 py-0.5 rounded">
                      ACTIVE
                    </span>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Error Message */}
      {job.phase === 'ERROR' && errorMsg && (
        <div className="mx-5 mb-4 p-3 rounded-xl bg-rose-50 border border-rose-200 text-sm text-rose-700">
          <strong>Error:</strong> {errorMsg}
        </div>
      )}

      {/* Actions */}
      <div className="p-5 border-t border-slate-200 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
        {job.phase !== 'DONE' && job.phase !== 'ERROR' && (
          <button
            onClick={() => setIsPolling(!isPolling)}
            className="flex items-center gap-2 px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs transition-colors"
          >
            {isPolling ? (
              <>
                <RefreshCw className="w-4 h-4" />
                <span>Pause Polling</span>
              </>
            ) : (
              <>
                <RefreshCw className="w-4 h-4" />
                <span>Resume Polling</span>
              </>
            )}
          </button>
        )}

        {!isComplete && job.phase !== 'ERROR' && (
          <button
            onClick={handleStartDetection}
            disabled={isPolling}
            className="flex items-center gap-2 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs transition-colors disabled:opacity-50"
          >
            <Zap className="w-4 h-4" />
            <span>Restart Detection</span>
          </button>
        )}

        {job.phase === 'ERROR' && (
          <button
            onClick={handleRetry}
            className="flex items-center gap-2 px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white font-bold text-xs transition-colors"
          >
            <RefreshCw className="w-4 h-4" />
            <span>Retry</span>
          </button>
        )}

        <button
          onClick={handleClose}
          className="flex items-center gap-2 px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs transition-colors w-full sm:w-auto"
        >
          <span>Close</span>
        </button>
      </div>
    </div>
  );
};