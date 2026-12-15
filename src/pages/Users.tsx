import React, { useState, useEffect, useMemo } from 'react';
import {
  Users, Plus, ShieldCheck, Car, Pencil, Trash2, X, Lock, UserCheck, Mail
} from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { api } from '../services/api';
import { useAuthStore } from '../store/authStore';

interface ManagedUser {
  id: string;
  username: string;
  email?: string;
  name: string;
  role: 'admin' | 'manager';
  roleLabel: string;
  initials: string;
  isActive: boolean;
  createdAt: string;
}

interface VehicleItem {
  id: string;
  plate: string;
  brand: string;
  manager?: string | null;
}

function normalizeName(str?: string | null) {
  return String(str || '').trim().toLocaleLowerCase('tr-TR').replace(/\s+/g, ' ');
}

export const UsersPage = () => {
  const { user: currentUser, initAuth } = useAuthStore();
  const [users, setUsers] = useState<ManagedUser[]>([]);
  const [vehicles, setVehicles] = useState<VehicleItem[]>([]);
  const [loading, setLoading] = useState(true);

  const [isModalOpen, setModalOpen] = useState(false);
  const [editingUser, setEditingUser] = useState<ManagedUser | null>(null);

  const [formName, setFormName] = useState('');
  const [formUsername, setFormUsername] = useState('');
  const [formEmail, setFormEmail] = useState('');
  const [formPassword, setFormPassword] = useState('');
  const [formRole, setFormRole] = useState<'admin' | 'manager'>('manager');
  const [formActive, setFormActive] = useState(true);
  const [formError, setFormError] = useState('');
  const [isSaving, setSaving] = useState(false);

  const fetchData = async () => {
    try {
      const [uRes, vRes] = await Promise.all([api.get('/users'), api.get('/vehicles')]);
      setUsers(uRes.data || []);
      setVehicles(vRes.data || []);
    } catch (err) {
      console.error('Kullanıcı verileri alınamadı:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, []);

  const distinctManagers = useMemo(() => {
    const map = new Map<string, string>();
    vehicles.forEach((v) => {
      const raw = String(v.manager || '').trim();
      if (!raw) return;
      const key = normalizeName(raw);
      if (!map.has(key)) map.set(key, raw);
    });
    return Array.from(map.values()).sort((a, b) => a.localeCompare(b, 'tr'));
  }, [vehicles]);

  const matchedForForm = useMemo(() => {
    const key = normalizeName(formName);
    if (!key) return [];
    return vehicles.filter((v) => normalizeName(v.manager) === key);
  }, [vehicles, formName]);

  const openCreateModal = () => {
    setEditingUser(null);
    setFormName('');
    setFormUsername('');
    setFormEmail('');
    setFormPassword('');
    setFormRole('manager');
    setFormActive(true);
    setFormError('');
    setModalOpen(true);
  };

  const openEditModal = (u: ManagedUser) => {
    setEditingUser(u);
    setFormName(u.name);
    setFormUsername(u.username);
    setFormEmail(u.email || '');
    setFormPassword('');
    setFormRole(u.role);
    setFormActive(u.isActive);
    setFormError('');
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');
    setSaving(true);
    try {
      if (editingUser) {
        const payload: any = {
          name: formName,
          username: formUsername,
          email: formEmail,
          role: formRole,
          isActive: formActive,
        };
        if (formPassword.trim()) payload.password = formPassword;
        const res = await api.put(`/users/${editingUser.id}`, payload);
        setUsers((prev) => prev.map((u) => (u.id === editingUser.id ? res.data : u)));
        if (editingUser.id === currentUser?.id) {
          await initAuth();
        }
      } else {
        const res = await api.post('/users', {
          name: formName,
          username: formUsername,
          email: formEmail,
          password: formPassword,
          role: formRole,
        });
        setUsers((prev) => [res.data, ...prev]);
      }
      setModalOpen(false);
    } catch (err: any) {
      setFormError(err?.response?.data?.error || 'Kullanıcı kaydedilemedi.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (u: ManagedUser) => {
    if (!window.confirm(`${u.name} (@${u.username}) kullanıcısını silmek istediğinize emin misiniz?`)) return;
    try {
      await api.delete(`/users/${u.id}`);
      setUsers((prev) => prev.filter((item) => item.id !== u.id));
    } catch (err: any) {
      alert(err?.response?.data?.error || 'Kullanıcı silinemedi.');
    }
  };

  const adminCount = users.filter((u) => u.role === 'admin').length;
  const managerCount = users.filter((u) => u.role === 'manager').length;

  return (
    <div className="flex flex-col gap-6 min-h-full pb-10">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight flex items-center gap-3">
            <div className="p-2 sm:p-2.5 bg-primary/10 rounded-xl shrink-0">
              <Users className="w-6 h-6 sm:w-7 sm:h-7 text-primary" />
            </div>
            Kullanıcı &amp; Yetki Yönetimi
          </h1>
          <p className="text-sm sm:text-base text-foreground/60 font-medium mt-2">
            Tam Yetkili yöneticiler oluşturun; Araç Sorumluları doğrudan araç karnesindeki Sorumlu Yönetici adına göre araçlarını otomatik görür.
          </p>
        </div>

        <button
          type="button"
          onClick={openCreateModal}
          className="px-4 sm:px-5 py-2.5 sm:py-3 rounded-2xl bg-primary text-primary-foreground font-bold text-sm shadow-lg shadow-primary/25 flex items-center justify-center gap-2 hover:opacity-95 active:scale-95 transition-all"
        >
          <Plus className="w-4 h-4 sm:w-5 sm:h-5" />
          Yeni Kullanıcı Oluştur
        </button>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 sm:gap-6">
        <div className="bg-card rounded-3xl border border-border shadow-sm p-5">
          <div className="flex items-center gap-3 mb-2">
            <div className="w-10 h-10 bg-primary/10 text-primary rounded-xl flex items-center justify-center">
              <Users className="w-5 h-5" />
            </div>
            <h3 className="font-bold text-foreground/75">Toplam Kullanıcı</h3>
          </div>
          <p className="text-3xl font-black">{users.length}</p>
        </div>
        <div className="bg-card rounded-3xl border border-border shadow-sm p-5">
          <div className="flex items-center gap-3 mb-2">
            <div className="w-10 h-10 bg-orange-500/10 text-orange-500 rounded-xl flex items-center justify-center">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <h3 className="font-bold text-foreground/75">Tam Yetkili</h3>
          </div>
          <p className="text-3xl font-black text-orange-500">{adminCount}</p>
        </div>
        <div className="bg-card rounded-3xl border border-border shadow-sm p-5">
          <div className="flex items-center gap-3 mb-2">
            <div className="w-10 h-10 bg-blue-500/10 text-blue-500 rounded-xl flex items-center justify-center">
              <Car className="w-5 h-5" />
            </div>
            <h3 className="font-bold text-foreground/75">Araç Sorumlusu</h3>
          </div>
          <p className="text-3xl font-black text-blue-500">{managerCount}</p>
        </div>
      </div>

      {/* Users Table */}
      <div className="bg-card rounded-3xl border border-border shadow-sm overflow-hidden">
        {loading ? (
          <div className="p-10 text-center font-bold text-foreground/50">Yükleniyor...</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse whitespace-nowrap">
              <thead>
                <tr className="bg-accent/30 text-foreground/60 text-xs xl:text-sm border-b border-border">
                  <th className="p-3 xl:p-4 font-bold">Ad Soyad (Sorumlu Adı)</th>
                  <th className="p-3 xl:p-4 font-bold">Kullanıcı Adı</th>
                  <th className="p-3 xl:p-4 font-bold">Yetki Grubu</th>
                  <th className="p-3 xl:p-4 font-bold">Araç Karnesi Eşleşmesi</th>
                  <th className="p-3 xl:p-4 font-bold text-center">Durum</th>
                  <th className="p-3 xl:p-4 font-bold text-center">İşlem</th>
                </tr>
              </thead>
              <tbody>
                {users.map((u) => {
                  const isSelf = u.id === currentUser?.id;
                  const matchedPlates = vehicles
                    .filter((v) => normalizeName(v.manager) === normalizeName(u.name))
                    .map((v) => v.plate);

                  return (
                    <tr key={u.id} className="border-b border-border hover:bg-accent/20 transition-colors">
                      <td className="p-3 xl:p-4">
                        <div className="flex items-center gap-3">
                          <div className="w-9 h-9 rounded-full bg-primary/15 text-primary font-black text-xs flex items-center justify-center shrink-0">
                            {u.initials}
                          </div>
                          <p className="font-bold text-sm">
                            {u.name} {isSelf && <span className="text-[10px] text-primary font-black">(Siz)</span>}
                          </p>
                        </div>
                      </td>
                      <td className="p-3 xl:p-4">
                        <div className="font-mono text-xs font-bold text-foreground/80">@{u.username}</div>
                        <div className={`text-[11px] font-semibold mt-0.5 flex items-center gap-1 ${u.email ? 'text-foreground/60' : 'text-amber-500'}`}>
                          <Mail className="w-3 h-3 shrink-0" />
                          {u.email || 'E-posta girilmemiş'}
                        </div>
                      </td>
                      <td className="p-3 xl:p-4">
                        {u.role === 'admin' ? (
                          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-orange-500/15 text-orange-500 border border-orange-500/25 text-xs font-black">
                            <ShieldCheck className="w-3.5 h-3.5" />
                            Tam Yetkili
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-blue-500/15 text-blue-500 border border-blue-500/25 text-xs font-black">
                            <UserCheck className="w-3.5 h-3.5" />
                            Araç Sorumlusu
                          </span>
                        )}
                      </td>
                      <td className="p-3 xl:p-4">
                        {u.role === 'admin' ? (
                          <span className="text-xs font-bold text-foreground/60">Tüm Filo ({vehicles.length} Araç)</span>
                        ) : matchedPlates.length === 0 ? (
                          <span className="text-xs font-bold text-orange-500">
                            Araç karnesinde "{u.name}" adına kayıtlı araç yok
                          </span>
                        ) : (
                          <div className="flex items-center gap-1 max-w-[260px] overflow-hidden">
                            <span className="text-xs font-black text-blue-500 shrink-0 mr-1">{matchedPlates.length} Araç:</span>
                            <span className="text-xs font-semibold text-foreground/75 truncate" title={matchedPlates.join(', ')}>
                              {matchedPlates.join(', ')}
                            </span>
                          </div>
                        )}
                      </td>
                      <td className="p-3 xl:p-4 text-center">
                        <span
                          className={`text-xs font-black px-2.5 py-1 rounded-lg border ${
                            u.isActive
                              ? 'bg-green-500/10 text-green-600 border-green-500/20'
                              : 'bg-red-500/10 text-red-500 border-red-500/20'
                          }`}
                        >
                          {u.isActive ? 'Aktif' : 'Pasif'}
                        </span>
                      </td>
                      <td className="p-3 xl:p-4 text-center">
                        <div className="flex items-center justify-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => openEditModal(u)}
                            className="px-2.5 py-1 rounded-lg bg-accent border border-border text-xs font-bold hover:text-primary flex items-center gap-1"
                          >
                            <Pencil className="w-3 h-3" />
                            Düzenle
                          </button>
                          {!isSelf && (
                            <button
                              type="button"
                              onClick={() => handleDelete(u)}
                              className="px-2.5 py-1 rounded-lg bg-red-500/10 text-red-500 border border-red-500/20 text-xs font-bold hover:bg-red-500 hover:text-white flex items-center gap-1 transition-colors"
                            >
                              <Trash2 className="w-3 h-3" />
                              Sil
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Create / Edit Modal */}
      <AnimatePresence>
        {isModalOpen && (
          <div className="fixed inset-0 z-[1300] flex items-center justify-center p-2 sm:p-6">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setModalOpen(false)}
              className="absolute inset-0 bg-background/80 backdrop-blur-sm"
            />
            <motion.div
              initial={{ opacity: 0, scale: 0.96, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 12 }}
              className="bg-card w-full max-w-2xl rounded-2xl sm:rounded-3xl border border-border shadow-2xl relative z-10 flex flex-col max-h-[92dvh] overflow-hidden"
            >
              <div className="p-4 sm:p-5 border-b border-border flex items-center justify-between bg-accent/30">
                <h2 className="text-lg sm:text-xl font-extrabold flex items-center gap-2.5">
                  <ShieldCheck className="w-5 h-5 text-primary" />
                  {editingUser ? `Kullanıcı Düzenle (@${editingUser.username})` : 'Yeni Kullanıcı Oluştur'}
                </h2>
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="p-2 rounded-xl hover:bg-accent text-foreground/60"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <form onSubmit={handleSave} className="p-4 sm:p-6 overflow-y-auto space-y-4">
                {formError && (
                  <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/25 text-red-500 text-xs font-bold">
                    {formError}
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-bold mb-1.5 text-foreground/75">
                      Ad Soyad (Araç Karnesi Sorumlu Adı)
                    </label>
                    <input
                      type="text"
                      required
                      value={formName}
                      onChange={(e) => setFormName(e.target.value)}
                      placeholder="Örn: Servetcan Küçüksolak"
                      className="w-full px-3.5 py-2.5 rounded-xl bg-background border border-border text-sm font-semibold focus:outline-none focus:ring-2 focus:ring-primary/40"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold mb-1.5 text-foreground/75">Kullanıcı Adı</label>
                    <input
                      type="text"
                      required
                      value={formUsername}
                      onChange={(e) => setFormUsername(e.target.value)}
                      placeholder="servetcan"
                      className="w-full px-3.5 py-2.5 rounded-xl bg-background border border-border text-sm font-semibold focus:outline-none focus:ring-2 focus:ring-primary/40"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold mb-1.5 text-foreground/75 flex items-center gap-1.5">
                    <Mail className="w-3.5 h-3.5 text-primary" />
                    E-Posta Adresi (Zorunlu) *
                  </label>
                  <input
                    type="email"
                    required
                    value={formEmail}
                    onChange={(e) => setFormEmail(e.target.value)}
                    placeholder="ornek@guraks.com.tr"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-background border border-border text-sm font-semibold focus:outline-none focus:ring-2 focus:ring-primary/40"
                  />
                  <p className="text-[11px] text-foreground/55 mt-1">
                    Bu kullanıcı araç zimmeti oluşturduğunda zimmet formu çıktısı otomatik olarak bu adrese gönderilir.
                  </p>
                </div>

                <div>
                  <label className="block text-xs font-bold mb-1.5 text-foreground/75 flex items-center gap-1.5">
                    <Lock className="w-3.5 h-3.5" />
                    {editingUser ? 'Yeni Şifre (Değiştirmek istemiyorsanız boş bırakın)' : 'Şifre'}
                  </label>
                  <input
                    type="password"
                    required={!editingUser}
                    value={formPassword}
                    onChange={(e) => setFormPassword(e.target.value)}
                    placeholder="En az 4 karakter"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-background border border-border text-sm font-semibold focus:outline-none focus:ring-2 focus:ring-primary/40"
                  />
                </div>

                {/* Role Selector */}
                <div>
                  <label className="block text-xs font-bold mb-2 text-foreground/75">Yetki Düzeyi</label>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <button
                      type="button"
                      onClick={() => setFormRole('admin')}
                      className={`text-left p-3.5 rounded-2xl border-2 transition-all ${
                        formRole === 'admin'
                          ? 'border-primary bg-primary/10'
                          : 'border-border bg-background hover:bg-accent/40'
                      }`}
                    >
                      <div className="flex items-center gap-2 font-extrabold text-sm">
                        <ShieldCheck className="w-4 h-4 text-primary" />
                        Tam Yetkili
                      </div>
                      <p className="text-[11px] font-medium text-foreground/65 mt-1">
                        Tüm araçlara erişebilir, tüm masraf/onay işlemlerini yönetir ve kullanıcı oluşturabilir.
                      </p>
                    </button>

                    <button
                      type="button"
                      onClick={() => setFormRole('manager')}
                      className={`text-left p-3.5 rounded-2xl border-2 transition-all ${
                        formRole === 'manager'
                          ? 'border-blue-500 bg-blue-500/10'
                          : 'border-border bg-background hover:bg-accent/40'
                      }`}
                    >
                      <div className="flex items-center gap-2 font-extrabold text-sm">
                        <UserCheck className="w-4 h-4 text-blue-500" />
                        Araç Sorumlusu
                      </div>
                      <p className="text-[11px] font-medium text-foreground/65 mt-1">
                        Araç karnesinde Sorumlu Yönetici olarak kendi adı yazan araçları görür, onay veremez, bakım talebi girebilir.
                      </p>
                    </button>
                  </div>
                </div>

                {/* Live Vehicle Manager Match Preview */}
                {formRole === 'manager' && (
                  <div className="border border-border rounded-2xl p-3.5 bg-accent/20 space-y-2.5">
                    {distinctManagers.length > 0 && (
                      <div>
                        <p className="text-[11px] font-bold text-foreground/70 mb-1.5">
                          Araç karnelerindeki mevcut sorumlulardan hızlı seçin:
                        </p>
                        <div className="flex flex-wrap gap-1.5">
                          {distinctManagers.map((m) => (
                            <button
                              key={m}
                              type="button"
                              onClick={() => setFormName(m)}
                              className={`px-2.5 py-1 rounded-lg text-xs font-bold border transition-colors ${
                                normalizeName(formName) === normalizeName(m)
                                  ? 'bg-primary text-primary-foreground border-primary'
                                  : 'bg-background border-border text-foreground/80 hover:border-primary/40'
                              }`}
                            >
                              {m}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}

                    <div className="pt-1">
                      <p className="text-xs font-extrabold flex items-center gap-1.5">
                        <Car className="w-4 h-4 text-primary" />
                        Araç Karnesi Eşleşmesi ({matchedForForm.length} Araç):
                      </p>
                      {matchedForForm.length > 0 ? (
                        <div className="flex flex-wrap gap-1.5 mt-2">
                          {matchedForForm.map((v) => (
                            <span
                              key={v.id}
                              className="px-2 py-1 rounded-lg bg-background border border-border text-xs font-bold"
                            >
                              {v.plate}
                            </span>
                          ))}
                        </div>
                      ) : (
                        <p className="text-[11px] font-semibold text-foreground/55 mt-1">
                          Şu anda araç karnesinde "{formName || '...'}" adına kayıtlı araç yok. Araç Yönetimi → Araç Karnesi → Düzenle üzerinden araçlara bu sorumlu adını atadığınızda otomatik görünür.
                        </p>
                      )}
                    </div>
                  </div>
                )}

                {editingUser && editingUser.id !== currentUser?.id && (
                  <label className="flex items-center gap-2.5 cursor-pointer pt-1">
                    <input
                      type="checkbox"
                      checked={formActive}
                      onChange={(e) => setFormActive(e.target.checked)}
                      className="w-4 h-4 accent-primary"
                    />
                    <span className="text-xs font-bold">Hesap Aktif (Giriş yapabilir)</span>
                  </label>
                )}

                <div className="flex items-center justify-end gap-2 pt-2 border-t border-border">
                  <button
                    type="button"
                    onClick={() => setModalOpen(false)}
                    className="px-4 py-2.5 rounded-xl bg-accent font-bold text-xs sm:text-sm"
                  >
                    Vazgeç
                  </button>
                  <button
                    type="submit"
                    disabled={isSaving}
                    className="px-5 py-2.5 rounded-xl bg-primary text-primary-foreground font-bold text-xs sm:text-sm shadow-lg shadow-primary/25 disabled:opacity-60"
                  >
                    {isSaving ? 'Kaydediliyor...' : editingUser ? 'Değişiklikleri Kaydet' : 'Kullanıcıyı Oluştur'}
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
};
