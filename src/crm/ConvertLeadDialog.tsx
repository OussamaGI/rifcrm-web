import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router';
import {
  Alert, Button, Checkbox, Dialog, DialogActions, DialogContent, DialogContentText, DialogTitle, FormControlLabel, Radio, RadioGroup, Stack, TextField,
} from '@mui/material';
import { errorMessage } from '../api/client';
import { useConvertLead } from '../api/records';
import type { CrmRecord, RecordRef } from '../api/types';
import { useAuth } from '../auth/AuthContext';
import { useNotify } from '../components/Notifier';
import { ReferenceInput } from './ReferenceInput';
import { useFullScreenDialog } from '../components/useFullScreenDialog';

const inDays = (n: number) => new Date(Date.now() + n * 86_400_000).toISOString().slice(0, 10);

/** Converts a lead into an account (new or existing), a contact and optionally an opportunity. */
export function ConvertLeadDialog({ lead, open, onClose }: { lead: CrmRecord; open: boolean; onClose: () => void }) {
  const fullScreen = useFullScreenDialog();
  const { can } = useAuth();
  const notify = useNotify();
  const navigate = useNavigate();
  const convert = useConvertLead();
  const company = (lead.data.company as string | undefined) ?? lead.title;
  const canCreateAccount = can('accounts:create');

  const [accountMode, setAccountMode] = useState<'new' | 'existing'>('new');
  const [accountName, setAccountName] = useState(company);
  const [account, setAccount] = useState<RecordRef | null>(null);
  const [withOpportunity, setWithOpportunity] = useState(false);
  const [opportunityName, setOpportunityName] = useState('');
  const [amount, setAmount] = useState('');
  const [closeDate, setCloseDate] = useState(inDays(30));
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setAccountMode(canCreateAccount ? 'new' : 'existing');
    setAccountName(company);
    setAccount(null);
    setWithOpportunity(false);
    setOpportunityName(`${company} - New Opportunity`);
    setAmount('');
    setCloseDate(inDays(30));
    setError(null);
  }, [open, company, canCreateAccount]);

  const amountInvalid = amount.trim() !== '' && (Number.isNaN(Number(amount)) || Number(amount) < 0);
  const invalid = (accountMode === 'new' ? !accountName.trim() : !account) || (withOpportunity && (!opportunityName.trim() || amountInvalid || !closeDate));

  const submit = async () => {
    setError(null);
    try {
      const result = await convert.mutateAsync({
        id: lead.id,
        ...(accountMode === 'existing' ? { accountId: account!.id } : { accountName: accountName.trim() }),
        createOpportunity: withOpportunity,
        ...(withOpportunity ? { opportunityName: opportunityName.trim(), closeDate, ...(amount.trim() ? { amount: Number(amount) } : {}) } : {}),
      });
      notify(`${lead.title} converted${result.movedRecords ? `; ${result.movedRecords} related item(s) moved to the contact` : ''}`);
      onClose();
      navigate(`/contacts/${result.contactId}`);
    } catch (err) {
      setError(errorMessage(err));
    }
  };

  return (
    <Dialog open={open} onClose={onClose} fullWidth maxWidth="sm" fullScreen={fullScreen}>
      <DialogTitle>Convert {lead.title}</DialogTitle>
      <DialogContent>
        <Stack spacing={2}>
          <DialogContentText>
            Creates a contact from this lead and links it to an account. Open tasks and activities move to the new contact, and the lead is marked Converted.
          </DialogContentText>
          {error && <Alert severity="error">{error}</Alert>}
          <RadioGroup row value={accountMode} onChange={(e) => setAccountMode(e.target.value as 'new' | 'existing')}>
            <FormControlLabel value="new" control={<Radio />} label="Create a new account" disabled={!canCreateAccount} />
            <FormControlLabel value="existing" control={<Radio />} label="Use an existing account" />
          </RadioGroup>
          {accountMode === 'new' ? (
            <TextField label="Account name" required value={accountName} onChange={(e) => setAccountName(e.target.value)} />
          ) : (
            <ReferenceInput label="Account" required targets={['accounts']} value={account} onChange={setAccount} />
          )}
          {can('opportunities:create') && (
            <FormControlLabel control={<Checkbox checked={withOpportunity} onChange={(e) => setWithOpportunity(e.target.checked)} />} label="Also create an opportunity" />
          )}
          {withOpportunity && (
            <>
              <TextField label="Opportunity name" required value={opportunityName} onChange={(e) => setOpportunityName(e.target.value)} />
              <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
                <TextField label="Amount" fullWidth value={amount} onChange={(e) => setAmount(e.target.value)} error={amountInvalid} helperText={amountInvalid ? 'Enter a positive number' : undefined} slotProps={{ htmlInput: { inputMode: 'decimal' } }} />
                <TextField label="Expected close date" type="date" required fullWidth value={closeDate} onChange={(e) => setCloseDate(e.target.value)} slotProps={{ inputLabel: { shrink: true } }} />
              </Stack>
            </>
          )}
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>Cancel</Button>
        <Button variant="contained" disabled={invalid} loading={convert.isPending} onClick={submit}>Convert</Button>
      </DialogActions>
    </Dialog>
  );
}
