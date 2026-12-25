"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";
import { toast } from "react-toastify";
import { Form } from "@/components/ui/form";
import { newPasswordSchema } from "@/lib/passwordSchema";
import { FormInput } from "@/share/components/FormInput";
import { FormButton } from "@/share/components/FormButtom";
import { postAuth } from "@/utils/authApi";
import AuthCard from "../components/AuthCard";

const schema = z
    .object({ newPassword: newPasswordSchema, confirmPassword: z.string() })
    .refine((data) => data.newPassword === data.confirmPassword, {
        message: "Mật khẩu xác nhận không khớp",
        path: ["confirmPassword"],
    });

export default function ResetPassword() {
    const router = useRouter();
    const [err, setErr] = useState("");
    const form = useForm<z.infer<typeof schema>>({
        resolver: zodResolver(schema),
        defaultValues: { newPassword: "", confirmPassword: "" },
    });

    const onSubmit = async ({ newPassword }: z.infer<typeof schema>) => {
        setErr("");
        try {
            // Token nằm sau dấu # nên trình duyệt không gửi nó lên máy chủ web.
            const token = new URLSearchParams(window.location.hash.slice(1)).get("token") ?? "";
            await postAuth("reset-password", { token, newPassword });
            toast.success("Đặt lại mật khẩu thành công, vui lòng đăng nhập");
            router.replace("/login");
        } catch (e) {
            setErr((e as Error).message);
        }
    };

    return (
        <AuthCard title="Đặt lại mật khẩu" description="Chọn mật khẩu mới, tối thiểu 8 ký tự gồm chữ và số">
            <Form {...form}>
                <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-5">
                    <FormInput control={form.control} name="newPassword" label="Mật khẩu mới" type="password" />
                    <FormInput
                        control={form.control}
                        name="confirmPassword"
                        label="Xác nhận mật khẩu"
                        type="password"
                    />
                    {err && (
                        <p className="text-center text-sm font-medium text-red-500">
                            {err}.{" "}
                            <Link href="/forgot-password" className="underline">
                                Gửi lại liên kết
                            </Link>
                        </p>
                    )}
                    <FormButton label="Đặt lại mật khẩu" loading={form.formState.isSubmitting} />
                </form>
            </Form>
        </AuthCard>
    );
}
