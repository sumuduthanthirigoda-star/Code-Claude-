import { useCallback, useEffect, useState } from 'react';
import { supabase } from '../lib/supabaseClient';

export interface AssessmentStatement {
  id: string;
  text: string;
  position: number;
}

export interface AssessmentBlock {
  id: string;
  position: number;
  statements: AssessmentStatement[];
}

export interface AssessmentResponse {
  block_id: string;
  most_statement_id: string;
  least_statement_id: string;
}

export type AssessmentStatus = 'loading' | 'in_progress' | 'completed' | 'expired' | 'error';

interface AssessmentData {
  candidateName: string | null;
  template: { title: string; roleTitle: string | null; timeLimitMinutes: number };
  blocks: AssessmentBlock[];
  responses: AssessmentResponse[];
}

export function useAssessmentTake(token: string) {
  const [status, setStatus] = useState<AssessmentStatus>('loading');
  const [data, setData] = useState<AssessmentData | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setStatus('loading');
    const { data: result, error } = await supabase.functions.invoke('get-assessment', {
      body: { token },
    });

    if (error) {
      setError(error.message);
      setStatus('error');
      return;
    }

    if (result.status === 'completed' || result.status === 'expired') {
      setStatus(result.status);
      return;
    }

    setData({
      candidateName: result.candidateName,
      template: result.template,
      blocks: result.blocks,
      responses: result.responses,
    });
    setStatus('in_progress');
  }, [token]);

  useEffect(() => {
    load();
  }, [load]);

  async function submitBlock(blockId: string, mostStatementId: string, leastStatementId: string) {
    const { data: result, error } = await supabase.functions.invoke('submit-assessment-response', {
      body: { token, blockId, mostStatementId, leastStatementId },
    });

    if (error) return { error: error.message, completed: false };
    return { error: null, completed: Boolean(result?.completed) };
  }

  return { status, data, error, submitBlock, reload: load };
}
