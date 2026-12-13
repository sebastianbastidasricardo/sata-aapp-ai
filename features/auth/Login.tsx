
import React, { useState, useEffect, useId } from 'react';
import { User, UserRole } from '../../types';
import { authenticateUser, verify2FA, registerOwner, requestPasswordReset, validateInvitation, completeInvitation, send2FAEmail } from '../../services/api';
import { ICONS } from '../../constants';
import SensorWaves from './SensorWaves';
import '@fontsource-variable/hanken-grotesk';
import './login.css';

interface LoginProps {
    onLogin: (user: User) => void;
    initialToken?: string | null;
}

type AuthView = 'login' | 'register' | 'forgot' | '2fa' | 'invite';
type LoginPortal = 'farm_user' | 'sata_admin' | 'sata_tech';

const PORTALS: { id: LoginPortal; tab: string; title: string; subtitle: string; placeholder: string; action: string; tone: number }[] = [
    { id: 'farm_user', tab: 'Empresa', title: 'Portal de empresas', subtitle: 'Gestiona tus activos y cultivos', placeholder: 'usuario@empresa.com', action: 'Ingresar a mi empresa', tone: 0.3 },
    { id: 'sata_admin', tab: 'Admin', title: 'Administración SATA', subtitle: 'Gestión global de la plataforma', placeholder: 'admin@sata.com', action: 'Ingresar como admin', tone: 1 },
    { id: 'sata_tech', tab: 'Tech', title: 'Soporte técnico', subtitle: 'Monitoreo de infraestructura', placeholder: 'tech@sata.com', action: 'Ingresar a soporte', tone: 0.6 },
];

interface FieldProps extends React.InputHTMLAttributes<HTMLInputElement> {
    label: string;
}

const Field: React.FC<FieldProps> = ({ label, type = 'text', className = '', ...props }) => {
    const id = useId();
    const [visible, setVisible] = useState(false);
    const isPassword = type === 'password';
    return (
        <div className={`sl-field ${isPassword ? 'has-toggle' : ''} ${className}`}>
            <label htmlFor={id}>{label}</label>
            <div className="sl-control">
                <input id={id} type={isPassword && visible ? 'text' : type} {...props} />
                {isPassword && (
                    <button
                        type="button"
                        className="sl-link sl-toggle"
                        aria-label={`${visible ? 'Ocultar' : 'Ver'} ${label.toLowerCase()}`}
                        onClick={() => setVisible(v => !v)}
                    >
                        {visible ? 'Ocultar' : 'Ver'}
                    </button>
                )}
            </div>
        </div>
    );
};

const Login: React.FC<LoginProps> = ({ onLogin, initialToken }) => {
    // View State
    const [view, setView] = useState<AuthView>('login');
    const [selectedPortal, setSelectedPortal] = useState<LoginPortal>('farm_user');
    
    const portal = PORTALS.find(p => p.id === selectedPortal)!;

    const [isLoading, setIsLoading] = useState(false);
    const [error, setError] = useState('');
    const [successMsg, setSuccessMsg] = useState('');

    // Form Data
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [confirmPassword, setConfirmPassword] = useState('');
    const [name, setName] = useState('');
    const [companyName, setCompanyName] = useState('');
    const [twoFACode, setTwoFACode] = useState('');

    // Temp user for 2FA flow
    const [tempUser, setTempUser] = useState<User | null>(null);

    // Invitation Data
    const [inviteToken, setInviteToken] = useState(initialToken || '');
    const [inviteEmail, setInviteEmail] = useState('');
    const [inviteData, setInviteData] = useState<{role?: string, company?: string}>({});

    // Effect to handle initial invitation securely
    useEffect(() => {
        if (initialToken) {
            setIsLoading(true);
            // Validate token BEFORE showing invite screen
            validateInvitation(initialToken).then(({ email, isValid, role, companyName }) => {
                setIsLoading(false);
                if (isValid) {
                    setInviteEmail(email);
                    setInviteData({ role, company: companyName });
                    setView('invite'); // Only switch view if valid
                } else {
                    setError('El enlace de invitación es inválido o ha expirado.');
                    setView('login'); // Redirect to login
                }
            });
        }
    }, [initialToken]);

    const handleLoginSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setError('');
        setIsLoading(true);
        
        try {
            const user = await authenticateUser(email, password);
            
            if (user) {
                // STRICT ROLE CHECKING: User must match the selected portal
                if (user.role !== selectedPortal) {
                    let portalName = "Empresas";
                    if (selectedPortal === 'sata_admin') portalName = "Administrativos";
                    if (selectedPortal === 'sata_tech') portalName = "Técnicos";
                    
                    setError(`Credenciales inválidas para el portal de ${portalName}. Verifique su rol.`);
                    setIsLoading(false);
                    return;
                }

                // Temporarily bypass 2FA until a domain is set up
                onLogin(user);
            } else {
                setError('Credenciales inválidas o cuenta inexistente.');
            }
        } catch (err: any) {
            setError(err.message || "Error al iniciar sesión.");
        } finally {
            setIsLoading(false);
        }
    };

    const handle2FASubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setError('');
        setIsLoading(true);
        if (!tempUser) return;

        const isValid = await verify2FA(tempUser.email, twoFACode);
        setIsLoading(false);

        if (isValid) {
            onLogin(tempUser);
        } else {
            setError('Código incorrecto o ha expirado. Por favor, solicite uno nuevo.');
        }
    };

    const handleRegisterSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setError('');
        if (password !== confirmPassword) {
            setError('Las contraseñas no coinciden.');
            return;
        }

        setIsLoading(true);
        try {
            const newUser = await registerOwner({ name, email, password, companyName });
            setIsLoading(false);
            onLogin(newUser);
        } catch (err: any) {
            setIsLoading(false);
            setError(err.message || 'Error en el registro');
        }
    };

    const handleForgotSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setError('');
        setIsLoading(true);
        await requestPasswordReset(email);
        setIsLoading(false);
        setSuccessMsg(`Se ha enviado un enlace de recuperación a ${email}`);
        setTimeout(() => {
            setSuccessMsg('');
            setView('login');
        }, 3000);
    };

    const handleInviteSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setError('');
        if (password !== confirmPassword) {
            setError('Las contraseñas no coinciden.');
            return;
        }

        setIsLoading(true);
        try {
            const user = await completeInvitation(inviteToken, password);
            setIsLoading(false);
            onLogin(user);
        } catch (err: any) {
            setIsLoading(false);
            setError(err.message || 'Error al completar el registro.');
        }
    };

    // --- RENDER HELPERS ---

    const goTo = (next: AuthView) => { setView(next); setError(''); setSuccessMsg(''); };

    const renderHeader = (title: string, subtitle: string) => (
        <div className="sl-head">
            <h1>{title}</h1>
            <p>{subtitle}</p>
        </div>
    );

    const renderSubmit = (label: string) => (
        <button type="submit" className="sl-submit" disabled={isLoading} aria-busy={isLoading}>
            {isLoading ? 'Un momento…' : label}
        </button>
    );

    const renderBackToLogin = () => (
        <div>
            <button type="button" onClick={() => goTo('login')} className="sl-link">
                Volver al inicio de sesión
            </button>
        </div>
    );

    // --- VIEWS (Changed to render functions to avoid remounting issues) ---

    const renderPortalSelector = () => (
        <div className="sl-portals" role="group" aria-label="Portal de acceso">
            {PORTALS.map(({ id, tab }) => (
                <button
                    key={id}
                    type="button"
                    aria-pressed={selectedPortal === id}
                    onClick={() => { setSelectedPortal(id); setError(''); }}
                >
                    {tab}
                </button>
            ))}
        </div>
    );

    const renderLoginView = () => (
        <form onSubmit={handleLoginSubmit}>
            {renderPortalSelector()}
            {renderHeader(portal.title, portal.subtitle)}

            <Field
                label="Correo electrónico"
                type="email"
                autoComplete="username"
                required
                value={email}
                onChange={e => setEmail(e.target.value)}
                placeholder={portal.placeholder}
            />
            <div>
                <Field
                    label="Contraseña"
                    type="password"
                    autoComplete="current-password"
                    required
                    value={password}
                    onChange={e => setPassword(e.target.value)}
                />
                <div className="sl-after">
                    <button type="button" onClick={() => goTo('forgot')} className="sl-link">
                        ¿Olvidaste tu contraseña?
                    </button>
                </div>
            </div>

            {renderSubmit(portal.action)}

            {selectedPortal === 'farm_user' && (
                <p className="sl-foot">
                    ¿No tienes cuenta?{' '}
                    <button type="button" className="sl-link" onClick={() => goTo('register')}>
                        Registrar mi empresa
                    </button>
                </p>
            )}
        </form>
    );

    const renderPasswordPair = (first: string, second: string) => (
        <div className="sl-pair">
            <Field
                label={first}
                type="password"
                autoComplete="new-password"
                required
                value={password}
                onChange={e => setPassword(e.target.value)}
            />
            <Field
                label={second}
                type="password"
                autoComplete="new-password"
                required
                value={confirmPassword}
                onChange={e => setConfirmPassword(e.target.value)}
            />
        </div>
    );

    const renderRegisterView = () => (
        <form onSubmit={handleRegisterSubmit}>
            {renderHeader('Registra tu empresa', 'Crea una cuenta para tu finca')}
            <Field
                label="Nombre de la empresa o finca"
                autoComplete="organization"
                required
                value={companyName}
                onChange={e => setCompanyName(e.target.value)}
                placeholder="AgroIndustrias El Sol"
            />
            <Field
                label="Nombre del propietario"
                autoComplete="name"
                required
                value={name}
                onChange={e => setName(e.target.value)}
                placeholder="Juan Pérez"
            />
            <Field
                label="Correo electrónico"
                type="email"
                autoComplete="username"
                required
                value={email}
                onChange={e => setEmail(e.target.value)}
                placeholder="juan@elsol.com"
            />
            {renderPasswordPair('Contraseña', 'Confirmar')}
            {renderSubmit('Crear cuenta')}
            {renderBackToLogin()}
        </form>
    );

    const renderTwoFAView = () => (
        <form onSubmit={handle2FASubmit}>
            {renderHeader('Confirma tu identidad', 'Enviamos un código de seguridad a tu correo')}
            <Field
                label="Código de verificación"
                type="text"
                inputMode="numeric"
                autoComplete="one-time-code"
                required
                value={twoFACode}
                onChange={e => setTwoFACode(e.target.value)}
                placeholder="000000"
                className="is-code"
            />
            {renderSubmit('Verificar acceso')}
            {renderBackToLogin()}
        </form>
    );

    const renderForgotView = () => (
        <form onSubmit={handleForgotSubmit}>
            {renderHeader('Recupera tu contraseña', 'Te enviaremos un enlace a tu correo')}
            <Field
                label="Correo electrónico"
                type="email"
                autoComplete="username"
                required
                value={email}
                onChange={e => setEmail(e.target.value)}
                placeholder="tu@correo.com"
            />
            {renderSubmit('Enviar enlace')}
            {renderBackToLogin()}
        </form>
    );

    const renderInviteView = () => (
        <form onSubmit={handleInviteSubmit}>
            {renderHeader('Activa tu cuenta', inviteData.company ? `${inviteData.company} te invitó a SATA` : 'Te invitaron a unirte a SATA')}
            <div className="sl-note">
                <strong>{inviteEmail || 'Cargando...'}</strong>
                {inviteData.role && (
                    <>Rol: {inviteData.role === 'owner' ? 'Propietario' : inviteData.role === 'admin' ? 'Administrador' : 'Miembro'}</>
                )}
            </div>
            {renderPasswordPair('Crea tu contraseña', 'Confírmala')}
            {renderSubmit('Activar cuenta e ingresar')}
            <div>
                <a href="/" className="sl-link">Ignorar invitación e ir al inicio</a>
            </div>
        </form>
    );

    return (
        <main className="sl">
            <SensorWaves alert={error ? 1 : 0} tone={portal.tone} />
            <div className="sl-brand">{ICONS.logo}</div>

            <div className="sl-story">
                <p>Ve el riesgo antes que tu cultivo.</p>
                <p>SATA lee los sensores de tu cultivo y estima el riesgo de botrytis con 48 a 72 horas de anticipación.</p>
            </div>

            <div className="sl-panel">
                {error && <div className="sl-note is-error" role="alert">{error}</div>}
                {successMsg && <div className="sl-note" role="status">{successMsg}</div>}

                {view === 'login' && renderLoginView()}
                {view === 'register' && renderRegisterView()}
                {view === '2fa' && renderTwoFAView()}
                {view === 'forgot' && renderForgotView()}
                {view === 'invite' && renderInviteView()}
            </div>
        </main>
    );
};

export default Login;
