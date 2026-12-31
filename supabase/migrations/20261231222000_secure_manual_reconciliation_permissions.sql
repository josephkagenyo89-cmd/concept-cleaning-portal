revoke all on function public.accounting_submit_financial_return(uuid) from public, anon;
grant execute on function public.accounting_submit_financial_return(uuid) to authenticated;
revoke all on function public.accounting_log_reconciliation_change() from public, anon;
