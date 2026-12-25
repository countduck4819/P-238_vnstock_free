"use client";

import { ReactNode, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";
import { FaFacebook, FaGoogle } from "react-icons/fa";

import { useAuth } from "@/auth/AuthProvider";
import { Form } from "@/components/ui/form";
import { cn } from "@/lib/utils";
import { FormInput } from "@/share/components/FormInput";
import { FormButton } from "@/share/components/FormButtom";
import { postAuth } from "@/utils/authApi";
import { API_BASE } from "@/utils/axiosInstance";
import AuthCard from "../components/AuthCard";

const loginSchema = z.object({
    email: z.string().email("Email không hợp lệ"),
    password: z.string().min(1, "Vui lòng nhập mật khẩu"),
});

type LoginValues = z.infer<typeof loginSchema>;

export default function Login() {
    const router = useRouter();
    const { refetchUser } = useAuth();
    const [err, setErr] = useState("");
    const [providers, setProviders] = useState({ google: false, facebook: false });
    const form = useForm<LoginValues>({
        resolver: zodResolver(loginSchema),
        defaultValues: { email: "", password: "" },
    });

    // Chỉ hiện nút của nhà cung cấp mà máy chủ đã cấu hình.
    useEffect(() => {
        fetch(`${API_BASE}/auth/providers`)
            .then((res) => (res.ok ? res.json() : null))
            .then((json) => json && setProviders(json))
            .catch(() => {});
    }, []);

    const onSubmit = async (values: LoginValues) => {
        setErr("");
        try {
            await postAuth("login", values);
            router.push("/home");
            await refetchUser();
        } catch (e) {
            setErr((e as Error).message);
        }
    };

    return (
        <AuthCard
            title="Đăng nhập FinSight"
            description="Nền tảng phân tích, công cụ đầu tư chứng khoán trên máy tính"
        >
            <Form {...form}>
                <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-5">
                    <FormInput control={form.control} name="email" label="Email" placeholder="Nhập email..." />
                    <FormInput
                        control={form.control}
                        name="password"
                        label="Mật khẩu"
                        placeholder="••••••••"
                        type="password"
                    />
                    <p className="text-right text-sm">
                        <Link
                            href="/forgot-password"
                            className="text-[#7C3AED] hover:underline dark:text-violet-400"
                        >
                            Quên mật khẩu?
                        </Link>
                    </p>

                    {err && <p className="text-red-500 text-sm text-center font-medium">{err}</p>}

                    <FormButton label="Đăng nhập" loading={form.formState.isSubmitting} />

                    {(providers.google || providers.facebook) && (
                        <>
                            <div className="relative flex items-center justify-center">
                                <span className="absolute w-full h-[1px] bg-gradient-to-r from-transparent via-[#E0CCFF] to-transparent"></span>
                                <span className="relative bg-white/80 dark:bg-slate-900 px-3 text-sm text-gray-500 dark:text-slate-400">
                                    hoặc
                                </span>
                            </div>
                            <div className="flex justify-center items-center mt-5 space-x-3">
                                {providers.google && (
                                    <SocialLoginButton
                                        label="Đăng nhập bằng Google"
                                        href={`${API_BASE}/auth/google`}
                                        className="text-[#DB4437] hover:bg-[#FDE8E6]"
                                    >
                                        <FaGoogle size={25} />
                                    </SocialLoginButton>
                                )}
                                {providers.facebook && (
                                    <SocialLoginButton
                                        label="Đăng nhập bằng Facebook"
                                        href={`${API_BASE}/auth/facebook`}
                                        className="text-[#1877F2] hover:bg-[#E9F0FF]"
                                    >
                                        <FaFacebook size={28} />
                                    </SocialLoginButton>
                                )}
                            </div>
                        </>
                    )}
                </form>
            </Form>

            <p className="text-center text-sm text-gray-500 dark:text-slate-400 mt-6">
                Chưa có tài khoản?{" "}
                <Link
                    href="/register"
                    className="text-[#7C3AED] dark:text-violet-400 font-medium hover:underline"
                >
                    Đăng ký ngay
                </Link>
            </p>
        </AuthCard>
    );
}

function SocialLoginButton({
    href,
    label,
    className,
    children,
}: {
    href: string;
    label: string;
    className: string;
    children: ReactNode;
}) {
    return (
        <a
            href={href}
            aria-label={label}
            title={label}
            className={cn(
                "w-12 h-12 flex items-center justify-center gap-2 rounded-full",
                "border border-[#E0CCFF] dark:border-slate-700 bg-white/80 dark:bg-slate-800 backdrop-blur-sm shadow-sm hover:shadow-[0_0_12px_rgba(147,51,234,0.15)] hover:scale-[1.03]",
                className,
            )}
        >
            {children}
        </a>
    );
}
