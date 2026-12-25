"use client";

import { useState } from "react";
import Link from "next/link";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";
import { Form } from "@/components/ui/form";
import { FormInput } from "@/share/components/FormInput";
import { FormButton } from "@/share/components/FormButtom";
import { postAuth } from "@/utils/authApi";
import AuthCard from "../components/AuthCard";

const schema = z.object({ email: z.string().email("Email không hợp lệ") });

export default function ForgotPassword() {
    const [err, setErr] = useState("");
    const [message, setMessage] = useState("");
    const form = useForm<z.infer<typeof schema>>({
        resolver: zodResolver(schema),
        defaultValues: { email: "" },
    });

    const onSubmit = async (values: z.infer<typeof schema>) => {
        setErr("");
        try {
            const res = await postAuth<{ message: string }>("forgot-password", values);
            setMessage(res.message);
        } catch (e) {
            setErr((e as Error).message);
        }
    };

    return (
        <AuthCard title="Quên mật khẩu" description="Nhập email đã đăng ký để nhận liên kết đặt lại mật khẩu">
            {message ? (
                <p className="rounded-xl bg-emerald-500/10 p-4 text-center text-sm text-emerald-700 dark:text-emerald-300">
                    {message} Liên kết có hiệu lực trong 30 phút.
                </p>
            ) : (
                <Form {...form}>
                    <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-5">
                        <FormInput control={form.control} name="email" label="Email" placeholder="Nhập email..." />
                        {err && <p className="text-center text-sm font-medium text-red-500">{err}</p>}
                        <FormButton label="Gửi liên kết" loading={form.formState.isSubmitting} />
                    </form>
                </Form>
            )}
            <p className="mt-6 text-center text-sm">
                <Link href="/login" className="font-medium text-[#7C3AED] hover:underline dark:text-violet-400">
                    Quay lại đăng nhập
                </Link>
            </p>
        </AuthCard>
    );
}
