import { useCallback, useEffect, useState } from 'react';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  Input,
  Modal,
  Pagination,
  Select,
  Spinner,
  useToast,
} from '../../components';
import { getAdminUsersApi, updateAdminUserStatusApi } from '../../api/admin';
import { useAuth } from '../../context/AuthContext';
import DashboardLayout from '../../layouts/DashboardLayout';

/**
 * AdminUsersPage — list, search, filter, and suspend/reactivate users.
 */
export default function AdminUsersPage() {
  const { user: currentUser } = useAuth();
  const toast = useToast();

  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [role, setRole] = useState('');
  const [status, setStatus] = useState('');
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);

  const [targetUser, setTargetUser] = useState(null);
  const [updating, setUpdating] = useState(false);

  const loadUsers = useCallback(async () => {
    setLoading(true);
    try {
      const res = await getAdminUsersApi({ search, role, status, page, limit: 12 });
      setItems(res.data?.items || []);
      setTotalPages(res.data?.totalPages || 1);
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to load users');
    } finally {
      setLoading(false);
    }
  }, [search, role, status, page, toast]);

  useEffect(() => {
    loadUsers();
  }, [loadUsers]);

  const handleConfirmStatus = async () => {
    if (!targetUser) return;
    setUpdating(true);
    try {
      const nextSuspended = !targetUser.isSuspended;
      const res = await updateAdminUserStatusApi(targetUser._id, nextSuspended);
      setItems((prev) =>
        prev.map((u) => (u._id === targetUser._id ? res.data.user : u))
      );
      toast.success(res.message || 'User status updated');
      setTargetUser(null);
    } catch (err) {
      toast.error(err.response?.data?.message || 'Could not update user status');
    } finally {
      setUpdating(false);
    }
  };

  return (
    <DashboardLayout role="admin" title="Users Management">
      <div className="space-y-6">
        {/* Filters */}
        <Card className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <Input
            label="Search users"
            placeholder="Name, email, or phone..."
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
          />
          <Select
            label="Role"
            value={role}
            onChange={(e) => {
              setRole(e.target.value);
              setPage(1);
            }}
            options={[
              { value: '', label: 'All roles' },
              { value: 'brand', label: 'Brand' },
              { value: 'owner', label: 'Owner' },
              { value: 'admin', label: 'Admin' },
            ]}
          />
          <Select
            label="Account status"
            value={status}
            onChange={(e) => {
              setStatus(e.target.value);
              setPage(1);
            }}
            options={[
              { value: '', label: 'All statuses' },
              { value: 'active', label: 'Active' },
              { value: 'suspended', label: 'Suspended' },
            ]}
          />
        </Card>

        {/* Results */}
        {loading ? (
          <div className="flex justify-center py-16">
            <Spinner size="lg" className="text-primary" />
          </div>
        ) : items.length === 0 ? (
          <EmptyState
            title="No users match your filters"
            description="Adjust the search query, role, or status filter to view accounts from MongoDB."
          />
        ) : (
          <Card padding="none" className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-surface-alt bg-bg/60 text-xs uppercase text-body">
                <tr>
                  <th className="px-4 py-3 font-medium">User</th>
                  <th className="px-4 py-3 font-medium">Role</th>
                  <th className="px-4 py-3 font-medium">Phone</th>
                  <th className="px-4 py-3 font-medium">Status</th>
                  <th className="px-4 py-3 font-medium text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-surface-alt">
                {items.map((u) => {
                  const isSelf = u._id === currentUser?._id;
                  return (
                    <tr key={u._id} className="hover:bg-bg/40">
                      <td className="px-4 py-3">
                        <p className="font-medium text-heading">{u.name}</p>
                        <p className="text-xs text-body">{u.email}</p>
                      </td>
                      <td className="px-4 py-3 capitalize">
                        <Badge variant={u.role === 'admin' ? 'primary' : 'sage'}>
                          {u.role}
                        </Badge>
                      </td>
                      <td className="px-4 py-3 text-body">{u.phone || '—'}</td>
                      <td className="px-4 py-3">
                        <Badge variant={u.isSuspended ? 'error' : 'neutral'}>
                          {u.isSuspended ? 'Suspended' : 'Active'}
                        </Badge>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <Button
                          size="sm"
                          variant={u.isSuspended ? 'secondary' : 'ghost'}
                          disabled={isSelf}
                          onClick={() => setTargetUser(u)}
                        >
                          {isSelf ? 'Current admin' : u.isSuspended ? 'Reactivate' : 'Suspend'}
                        </Button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </Card>
        )}

        <Pagination page={page} totalPages={totalPages} onPageChange={setPage} />
      </div>

      {/* Confirm suspend / reactivate modal */}
      <Modal
        isOpen={Boolean(targetUser)}
        onClose={() => setTargetUser(null)}
        title={targetUser?.isSuspended ? 'Reactivate User' : 'Suspend User'}
        footer={
          <>
            <Button variant="ghost" onClick={() => setTargetUser(null)}>
              Cancel
            </Button>
            <Button loading={updating} onClick={handleConfirmStatus}>
              {targetUser?.isSuspended ? 'Reactivate' : 'Suspend'}
            </Button>
          </>
        }
      >
        <p>
          Are you sure you want to{' '}
          <strong>{targetUser?.isSuspended ? 'reactivate' : 'suspend'}</strong>{' '}
          <strong>{targetUser?.name}</strong> ({targetUser?.email})?
        </p>
      </Modal>
    </DashboardLayout>
  );
}
