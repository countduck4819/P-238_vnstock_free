"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";
import { toast } from "react-toastify";

import { useAuth } from "@/auth/AuthProvider";
import { Form } from "@/components/ui/form";
import { newPasswordSchema } from "@/lib/passwordSchema";
import { FormInput } from "@/share/components/FormInput";
import { FormButton } from "@/share/components/FormButtom";
import { postAuth } from "@/utils/authApi";
import AuthCard from "../components/AuthCard";

const registerSchema = z
    .object({
        username: z
            .string()
            .trim()
            .min(3, "Tên đăng nhập tối thiểu 3 ký tự")
            .max(50, "Tên đăng nhập tối đa 50 ký tự"),
        fullName: z.string().trim().max(100, "Họ tên tối đa 100 ký tự"),
        email: z.string().email("Email không hợp lệ"),
        password: newPasswordSchema,
        confirmPassword: z.string(),
    })
    .refine((data) => data.password === data.confirmPassword, {
        message: "Mật khẩu xác nhận không khớp",
        path: ["confirmPassword"],
    });

type RegisterValues = z.infer<typeof registerSchema>;

export default function Register() {
    const router = useRouter();
    const { refetchUser } = useAuth();
    const [err, setErr] = useState("");

    const form = useForm<RegisterValues>({
        resolver: zodResolver(registerSchema),
        defaultValues: {
            username: "",
            fullName: "",
            email: "",
            password: "",
            confirmPassword: "",
        },
    });

    const onSubmit = async ({ username, fullName, email, password }: RegisterValues) => {
        setErr("");
        try {
            await postAuth("register", { username, fullName, email, password });
            toast.success("Tạo tài khoản thành công!");
            router.push("/home");
            await refetchUser();
        } catch (e) {
            setErr((e as Error).message);
        }
    };

    return (
        <AuthCard
            title="Đăng ký tài khoản"
            description="Tham gia FinSight để sử dụng toàn bộ tính năng phân tích"
        >
            <Form {...form}>
                <form autoComplete="off" onSubmit={form.handleSubmit(onSubmit)} className="space-y-5">
                    <FormInput name="username" control={form.control} label="Tên đăng nhập" />
                    <FormInput name="fullName" control={form.control} label="Họ tên (không bắt buộc)" />
                    <FormInput name="email" control={form.control} label="Email" />
                    <FormInput name="password" control={form.control} label="Mật khẩu" type="password" />
                    <FormInput
                        name="confirmPassword"
                        control={form.control}
                        label="Xác nhận mật khẩu"
                        type="password"
                    />

                    {err && <p className="text-red-500 text-center text-sm">{err}</p>}

                    <FormButton label="Đăng ký" loading={form.formState.isSubmitting} />

                    <p className="text-center text-sm text-gray-500 dark:text-slate-400 mt-4">
                        Đã có tài khoản?{" "}
                        <Link
                            href="/login"
                            className="text-[#7C3AED] dark:text-violet-400 font-medium hover:underline"
                        >
                            Đăng nhập ngay
                        </Link>
                    </p>
                </form>
            </Form>
        </AuthCard>
    );
}
